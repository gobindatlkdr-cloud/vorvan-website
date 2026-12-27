-- VORVAN live enquiries and private credit reports. Run once on vorvan-dev-india.
-- Requires the existing email profiles, admin ACL and Supabase Storage/Realtime.
-- No existing customer rows, admin factors, review transitions or audit triggers are changed.
begin;
set local lock_timeout = '5s';

-- These helpers only answer questions about the current signed-in user. Ignore user_metadata.
create or replace function vorvan_authz.verified_applicant() returns boolean
language sql stable security definer set search_path = '' as $$
 select exists (
  select 1 from auth.users u
  join public.vorvan_customer_intake_profiles p on p.user_id=u.id
  where u.id=(select auth.uid()) and u.email_confirmed_at is not null
    and not u.is_anonymous and u.deleted_at is null
    and lower(u.email)=lower(auth.jwt()->>'email')
    and lower(p.email)=lower(u.email)
    and exists (select 1 from auth.sessions s where s.user_id=u.id
      and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()))
 )
$$;
create or replace function vorvan_authz.report_owner() returns boolean
language sql stable security definer set search_path = '' as $$
 select coalesce(auth.jwt()->>'aal'='aal2',false) and exists (
  select 1 from auth.users u
  join public.vorvan_admin_acl a on a.email=lower(u.email)
  join auth.sessions s on s.user_id=u.id
  where u.id=(select auth.uid()) and u.email_confirmed_at is not null
    and not u.is_anonymous and u.deleted_at is null and lower(u.email)=lower(auth.jwt()->>'email')
    and a.admin_role='owner' and a.enabled is true
    and s.id::text=auth.jwt()->>'session_id' and s.aal::text='aal2'
    and (s.not_after is null or s.not_after>now())
 )
$$;
revoke all on function vorvan_authz.verified_applicant(), vorvan_authz.report_owner() from public,anon;
grant execute on function vorvan_authz.verified_applicant(), vorvan_authz.report_owner() to authenticated;

alter table public.vorvan_customer_enquiries
 drop constraint vorvan_customer_enquiries_loan_category_check,
 add constraint vorvan_customer_enquiries_loan_category_check
   check (loan_category in ('personal','business','education','short_term','credit_card')),
 add column loan_amount bigint check (loan_amount between 1 and 9999999999),
 add column monthly_income bigint check (monthly_income between 0 and 999999999),
 add column employment_type varchar(24) check (employment_type in ('salaried','self_employed','student','homemaker','other')),
 add column city varchar(80) check (city=btrim(city) and char_length(city)>=2 and city !~ '[<>[:cntrl:]]'),
 add column pin_code varchar(6) check (pin_code ~ '^[1-9][0-9]{5}$'),
 add column enquiry_consent varchar(32),
 add constraint vorvan_live_enquiry_fields check (
  (enquiry_consent is null and loan_amount is null and monthly_income is null and employment_type is null
   and city is null and pin_code is null and loan_category<>'credit_card')
  or (enquiry_consent is not null and enquiry_consent='manual_review_v1' and loan_amount is not null
   and monthly_income is not null and employment_type is not null and city is not null and pin_code is not null));
-- Historic rows keep their empty optional fields. Only the new complete shape may be inserted.
alter table public.vorvan_customer_enquiries enable row level security;
alter policy vorvan_enquiry_customer_own_submit on public.vorvan_customer_enquiries
 with check ((select auth.uid())=user_id and (select vorvan_authz.verified_applicant())
  and status='received' and staff_reply='' and updated_by_admin is null
  and enquiry_consent='manual_review_v1' and enquiry_topic='eligibility_question');
grant select(loan_amount,monthly_income,employment_type,city,pin_code,enquiry_consent),
 insert(loan_amount,monthly_income,employment_type,city,pin_code,enquiry_consent)
 on public.vorvan_customer_enquiries to authenticated;

-- Only the Edge service can allocate a slot or write a result. Each reservation
-- consumes one of ten unique slots, including errors after the file is accepted.
create table public.vorvan_credit_reports (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete restrict,
 week_start date not null,
 slot smallint not null check (slot between 1 and 10),
 created_at timestamptz not null default now(),
 consent_version text not null check (consent_version='pdf_review_v1'),
 status text not null default 'reserved' check(status in ('reserved','ready','failed')),
 review jsonb check (jsonb_typeof(review)='object' and octet_length(review::text)<16000),
 constraint vorvan_review_complete check ((status='ready')=(review is not null)),
 unique (user_id,week_start,slot)
);
create index vorvan_reports_recent on public.vorvan_credit_reports(created_at desc) where status='ready';
alter table public.vorvan_credit_reports enable row level security;
revoke all on public.vorvan_credit_reports from public,anon,authenticated,service_role;
grant select(id,user_id,created_at,status,review,consent_version) on public.vorvan_credit_reports to authenticated;
grant select,insert,update(status,review) on public.vorvan_credit_reports to service_role;
create policy vorvan_report_read on public.vorvan_credit_reports for select to authenticated
 using (status='ready' and ((user_id=(select auth.uid()) and (select vorvan_authz.verified_applicant()))
   or (select vorvan_authz.report_owner())));

-- A unique constraint arbitrates parallel uploads, even from multiple devices.
create function public.vorvan_reserve_report(applicant uuid, consent text) returns uuid
language plpgsql security invoker set search_path='' as $$
declare monday date := date_trunc('week',now() at time zone 'Asia/Kolkata')::date;
        report_id uuid;
begin
 for n in 1..10 loop
  insert into public.vorvan_credit_reports (user_id,week_start,slot,consent_version)
   values(applicant,monday,n,consent)
   on conflict(user_id,week_start,slot) do nothing returning id into report_id;
  if report_id is not null then return report_id; end if;
 end loop;
 return null;
end $$;
revoke all on function public.vorvan_reserve_report(uuid,text) from public,anon,authenticated;
grant execute on function public.vorvan_reserve_report(uuid,text) to service_role;

-- Count reserved/failed slots too without disclosing pending object keys.
create function vorvan_authz.report_usage() returns integer
language sql stable security definer set search_path='' as $$
 select count(*)::integer from public.vorvan_credit_reports
  where user_id=(select auth.uid()) and week_start=date_trunc('week',now() at time zone 'Asia/Kolkata')::date
$$;
revoke all on function vorvan_authz.report_usage() from public,anon;
grant execute on function vorvan_authz.report_usage() to authenticated;
create function public.vorvan_report_quota() returns table(used integer, resets_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select vorvan_authz.report_usage(),
   (date_trunc('week',now() at time zone 'Asia/Kolkata')+interval '7 days') at time zone 'Asia/Kolkata'
 where (select vorvan_authz.verified_applicant())
$$;
revoke all on function public.vorvan_report_quota() from public,anon;
grant execute on function public.vorvan_report_quota() to authenticated;

-- 5 MiB private bucket. Never create public or signed URLs. Use the Storage API for files.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('credit-reports','credit-reports',false,5242880,array['application/pdf']);
create function vorvan_authz.reserved_pdf(object_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists (select 1 from public.vorvan_credit_reports r
  where r.user_id=(select auth.uid()) and r.status='reserved'
  and r.created_at>now()-interval '5 minutes'
  and object_name=r.user_id::text||'/'||r.id::text||'.pdf')
$$;
revoke all on function vorvan_authz.reserved_pdf(text) from public,anon;
grant execute on function vorvan_authz.reserved_pdf(text) to authenticated;
create policy vorvan_pdf_insert on storage.objects for insert to authenticated
 with check (bucket_id='credit-reports' and storage.allow_only_operation('storage.object.upload')
  and owner_id=(select auth.uid()::text) and (select vorvan_authz.verified_applicant())
  and vorvan_authz.reserved_pdf(name));
create policy vorvan_pdf_read on storage.objects for select to authenticated
 using (bucket_id='credit-reports' and storage.allow_only_operation('storage.object.get_authenticated')
  and exists (select 1 from public.vorvan_credit_reports r
    where r.status='ready' and r.user_id::text=storage.objects.owner_id
    and storage.objects.name=r.user_id::text||'/'||r.id::text||'.pdf'
    and (r.user_id=(select auth.uid()) or (select vorvan_authz.report_owner()))));
-- No update, upsert, delete, list, copy or signing policy.

-- Wake the owner queue without broadcasting PII, IDs, amounts, or PDF content.
create policy vorvan_owner_queue_signal on realtime.messages for select to authenticated
 using ((select realtime.topic())='vorvan-owner-intake' and extension='broadcast'
  and (select vorvan_authz.report_owner()));
create function private.vorvan_notify_owner() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform realtime.send('{}'::jsonb,'refresh','vorvan-owner-intake',true);
 return new;
end $$;
revoke all on function private.vorvan_notify_owner() from public,anon,authenticated;
create trigger vorvan_new_enquiry after insert on public.vorvan_customer_enquiries
 for each row execute function private.vorvan_notify_owner();
create trigger vorvan_new_review after update of status on public.vorvan_credit_reports
 for each row when (new.status='ready' and old.status is distinct from new.status)
 execute function private.vorvan_notify_owner();
notify pgrst, 'reload schema';
commit;
