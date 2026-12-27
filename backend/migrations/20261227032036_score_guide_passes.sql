-- Run once after 20261226182857_live_intake_credit_reports.sql. INR whole rupees.
begin;
set local lock_timeout='5s';

create table public.vorvan_ai_passes(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete restrict,
 pass_type text not null check(pass_type in ('starter_19','renewal_29')),
 amount_paid integer not null default 0,
 payment_status text not null default 'pending' check(payment_status in ('pending','paid','failed','refunded')),
 gateway_order_id text not null unique check(gateway_order_id ~ '^[a-zA-Z0-9_-]{6,63}$'),
 created_at timestamptz not null default now(),
 starts_at timestamptz,
 expires_at timestamptz,
 constraint vorvan_pass_inr_and_term check (
   (payment_status in ('pending','failed') and amount_paid=0 and starts_at is null and expires_at is null)
   or (payment_status in ('paid','refunded') and starts_at is not null and expires_at is not null
   and expires_at=starts_at+interval '168 hours' and amount_paid=case pass_type when 'starter_19' then 19 else 29 end))
);
create index vorvan_pass_history on public.vorvan_ai_passes(user_id,expires_at desc);
create unique index vorvan_one_starter on public.vorvan_ai_passes(user_id)
 where pass_type='starter_19' and payment_status in ('paid','refunded');
alter table public.vorvan_ai_passes enable row level security;
revoke all on public.vorvan_ai_passes from public,anon,authenticated,service_role;
grant select on public.vorvan_ai_passes to authenticated,service_role;
grant insert(user_id,pass_type,gateway_order_id),update(payment_status,amount_paid) on public.vorvan_ai_passes to service_role;
create policy vorvan_my_passes on public.vorvan_ai_passes for select to authenticated
 using ((user_id=(select auth.uid()) and (select vorvan_authz.verified_applicant())) or (select vorvan_authz.report_owner()));

-- Reserved for a future verified server callback. Neither the quote endpoint nor
-- the owner test writes payment rows. Never accept an activation from a browser.
create function private.vorvan_pass_transition() returns trigger
language plpgsql security invoker set search_path='' as $$
declare first_purchase boolean;
begin
 if tg_op='INSERT' then
  if new.payment_status<>'pending' then raise exception 'pending order required';end if;
  return new;
 end if;
 if old.payment_status=new.payment_status and old.amount_paid=new.amount_paid then return old;end if;
 if old.payment_status='paid' and new.payment_status='refunded' then return new;end if;
 if old.payment_status<>'pending' or new.payment_status not in ('paid','failed') then raise exception 'invalid payment transition'; end if;
 if new.payment_status='failed' then return new;end if;
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,128));
 if exists(select 1 from public.vorvan_ai_passes where user_id=new.user_id
  and payment_status='paid' and expires_at>now()) then raise exception 'pass already active';end if;
 select not exists(select 1 from public.vorvan_ai_passes where user_id=new.user_id and payment_status in ('paid','refunded')) into first_purchase;
 if first_purchase<>(new.pass_type='starter_19') then raise exception 'wrong pass type';end if;
 new.starts_at:=now();new.expires_at:=new.starts_at+interval '168 hours';
 return new;
end $$;
revoke all on function private.vorvan_pass_transition() from public,anon,authenticated;
create trigger vorvan_pass_state before insert or update on public.vorvan_ai_passes
 for each row execute function private.vorvan_pass_transition();

-- Test entitlement is separate from purchases, limited to one selected applicant,
-- reversible and recorded with the owner ID. No global client flag.
create table private.vorvan_guide_previews(
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 granted_by uuid not null,
 starts_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '168 hours'),
 revoked_at timestamptz, revoked_by uuid
);
create index vorvan_preview_account on private.vorvan_guide_previews(user_id,expires_at desc);
alter table private.vorvan_guide_previews enable row level security;
revoke all on private.vorvan_guide_previews from public,anon,authenticated,service_role;
create function vorvan_authz.owner_guide_test(applicant uuid, enabled boolean)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare until_time timestamptz;
begin
 if not vorvan_authz.report_owner() then raise exception 'owner MFA required' using errcode='42501';end if;
 if not exists(select 1 from public.vorvan_customer_intake_profiles where user_id=applicant)
  then raise exception 'unknown applicant'; end if;
 perform pg_advisory_xact_lock(hashtextextended(applicant::text,129));
 select max(expires_at) into until_time from private.vorvan_guide_previews
  where user_id=applicant and revoked_at is null and expires_at>now();
 if enabled is true and until_time is null then
  insert into private.vorvan_guide_previews(user_id,granted_by) values(applicant,auth.uid())
   returning expires_at into until_time;
 elsif enabled is false then
  update private.vorvan_guide_previews set revoked_at=now(),revoked_by=auth.uid()
    where user_id=applicant and revoked_at is null and expires_at>now();
  return null;
 end if;
 return until_time;
end $$;
create function public.vorvan_owner_guide_test(applicant uuid, enabled boolean default null)
returns timestamptz language sql security invoker set search_path='' as $$
 select vorvan_authz.owner_guide_test(applicant,enabled)
$$;
revoke all on function vorvan_authz.owner_guide_test(uuid,boolean),public.vorvan_owner_guide_test(uuid,boolean) from public,anon;
grant execute on function vorvan_authz.owner_guide_test(uuid,boolean),public.vorvan_owner_guide_test(uuid,boolean) to authenticated;

-- The service parses a labelled score. Old PDF reviews keep their original free terms.
alter table public.vorvan_credit_reports
 drop constraint vorvan_credit_reports_consent_version_check,
 add constraint vorvan_credit_reports_consent_version_check check(consent_version in ('pdf_review_v1','score_guide_v2')),
 add column credit_score smallint check(credit_score between 300 and 900),
 add column factors text[] not null default '{}',
 add column pdf_deleted_at timestamptz,
 add constraint vorvan_new_report_score check (
  (consent_version='pdf_review_v1' and credit_score is null)
  or (consent_version='score_guide_v2' and (status<>'ready' or credit_score is not null)));
create index vorvan_latest_score on public.vorvan_credit_reports(user_id,created_at desc,id desc)
 where status='ready' and credit_score is not null;
-- Do not expose the underlying review via PostgREST or GraphQL, even to the uploader.
revoke select on public.vorvan_credit_reports from public,anon,authenticated;
revoke select(review) on public.vorvan_credit_reports from public,anon,authenticated;
grant select(id,user_id,created_at,status,consent_version,pdf_deleted_at) on public.vorvan_credit_reports to authenticated;
grant update(credit_score,factors,pdf_deleted_at) on public.vorvan_credit_reports to service_role;
alter policy vorvan_pdf_read on storage.objects using (
 bucket_id='credit-reports' and storage.allow_only_operation('storage.object.get_authenticated')
 and exists (select 1 from public.vorvan_credit_reports r
   where r.status='ready' and r.pdf_deleted_at is null and r.user_id::text=storage.objects.owner_id
   and storage.objects.name=r.user_id::text||'/'||r.id::text||'.pdf'
   and (r.user_id=(select auth.uid()) or (select vorvan_authz.report_owner()))));

-- A PDF deletion never creates access, resets a quota or reverts to an older score.
create function vorvan_authz.latest_credit_score() returns integer
language sql stable security definer set search_path='' as $$
 select credit_score from public.vorvan_credit_reports
 where user_id=(select auth.uid()) and status='ready' and credit_score is not null
 order by created_at desc,id desc limit 1
$$;
create function vorvan_authz.can_enquire() returns boolean
language sql stable security invoker set search_path='' as $$
 select coalesce(vorvan_authz.latest_credit_score()>=700,false)
$$;
revoke all on function vorvan_authz.latest_credit_score(),vorvan_authz.can_enquire() from public,anon;
grant execute on function vorvan_authz.latest_credit_score(),vorvan_authz.can_enquire() to authenticated;
-- Restrictive by design. The existing permissive verified-owner, profile, fields
-- and consent checks as well as the separate staff status audit are unchanged.
create policy vorvan_enquiry_score_gate on public.vorvan_customer_enquiries as restrictive for insert
 to authenticated with check ((select vorvan_authz.can_enquire()));

create function vorvan_authz.guide_access() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); score integer; expiry timestamptz; preview timestamptz; returning_user boolean;
begin
 if uid is null or not vorvan_authz.verified_applicant() then
  raise exception 'verified profile required' using errcode='42501';end if;
 score:=vorvan_authz.latest_credit_score();
 select max(expires_at) filter(where payment_status='paid' and starts_at<=now() and now()<expires_at),
        count(*) filter(where payment_status in ('paid','refunded'))>0 into expiry,returning_user
 from public.vorvan_ai_passes where user_id=uid;
 select max(expires_at) into preview from private.vorvan_guide_previews
  where user_id=uid and revoked_at is null and starts_at<=now() and now()<expires_at;
 return jsonb_build_object('score',score,'can_enquire',vorvan_authz.can_enquire(),
  'tier',case when score is null then 0 when score<700 then 1 when score<750 then 2 else 3 end,
  'pass_type',case when returning_user then 'renewal_29' else 'starter_19' end,
  'price',case when returning_user then 29 else 19 end,
  'expires_at',greatest(expiry,preview),'test_access',preview is not null and expiry is null,
  'server_time',now());
end $$;
create function public.vorvan_guide_access() returns jsonb
language sql stable security invoker set search_path='' as $$ select vorvan_authz.guide_access() $$;
create function vorvan_authz.my_guide(page_number integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare info jsonb:=vorvan_authz.guide_access(); items jsonb;
begin
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'created_at',r.created_at,'score',r.credit_score,
  'factors',r.factors,'pdf_deleted_at',r.pdf_deleted_at,
  'review',case when r.consent_version='pdf_review_v1' or r.credit_score>=750 or
    info->>'expires_at' is not null then r.review else null end) order by r.created_at desc,r.id desc),
  '[]'::jsonb) into items
 from (select * from public.vorvan_credit_reports where user_id=auth.uid() and status='ready'
       order by created_at desc,id desc limit 30 offset (30::bigint*greatest(page_number,0))) r;
 return info||jsonb_build_object('reports',items,'latest_id',(
  select id from public.vorvan_credit_reports where user_id=auth.uid() and status='ready'
  order by created_at desc,id desc limit 1));
end $$;
create function public.vorvan_my_guide(page_number integer default 0) returns table(guide jsonb)
language sql stable security invoker set search_path='' as $$ select vorvan_authz.my_guide(page_number) $$;
revoke all on function vorvan_authz.guide_access(),public.vorvan_guide_access(),vorvan_authz.my_guide(integer),public.vorvan_my_guide(integer) from public,anon;
grant execute on function vorvan_authz.guide_access(),public.vorvan_guide_access(),vorvan_authz.my_guide(integer),public.vorvan_my_guide(integer) to authenticated;

-- Only the Edge deletion endpoint calls this after Storage API removal.
-- Verify absence before claiming success, including retries of interrupted requests.
create function public.vorvan_confirm_pdf_deletion(applicant uuid,report uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 update public.vorvan_credit_reports r set pdf_deleted_at=coalesce(r.pdf_deleted_at,now())
 where r.user_id=applicant and r.id=report and r.status='ready'
 and not exists(select 1 from storage.objects o where o.bucket_id='credit-reports'
  and o.name=applicant::text||'/'||report::text||'.pdf');
 return found;
end $$;
revoke all on function public.vorvan_confirm_pdf_deletion(uuid,uuid) from public,anon,authenticated;
grant execute on function public.vorvan_confirm_pdf_deletion(uuid,uuid) to service_role;
notify pgrst,'reload schema';
commit;
