-- Apply after score_guide_passes. One corporate HTTPS destination per product.
-- No outbound requests, default destinations, lender data feeds or grants of owner access.
begin;
set local lock_timeout='5s';

create table public.vorvan_partner_product_links (
 category text primary key check (category in ('personal','business','education','short_term','credit_card')),
 application_url text,
 revision bigint not null default 0 check (revision>=0),
 updated_at timestamptz not null default now(),
 updated_by uuid
);
insert into public.vorvan_partner_product_links(category)
 values ('personal'),('business'),('education'),('short_term'),('credit_card');
alter table public.vorvan_partner_product_links enable row level security;
revoke all on public.vorvan_partner_product_links from public,anon,authenticated,service_role;
grant select(category,application_url,revision,updated_at),update(application_url)
 on public.vorvan_partner_product_links to authenticated;
create policy vorvan_partner_owner_select on public.vorvan_partner_product_links for select to authenticated
 using ((select vorvan_authz.report_owner()));
create policy vorvan_partner_owner_update on public.vorvan_partner_product_links for update to authenticated
 using ((select vorvan_authz.report_owner())) with check ((select vorvan_authz.report_owner()));

-- Require an ordinary public DNS host. Reject userinfo, ports, encoded hosts,
-- protocol-relative URLs, messaging endpoints and customer contact parameters.
create function private.vorvan_check_partner_url() returns trigger
language plpgsql security invoker set search_path='' as $$
declare u text:=new.application_url; host text;
begin
 if u is not null then
  host:=lower(substring(u from '^https://([^/?#]+)'));
  if length(u)>2048 or host is null or length(host)>253
   or host !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$'
   or host ~ '(^|\.)(localhost|local|internal|invalid|test|example|onion|arpa|lan|home|localdomain|localtest\.me|nip\.io|sslip\.io|wa\.me|whatsapp\.com|whatsapp\.net|t\.me|telegram\.me|telegram\.org|m\.me|bit\.ly|tinyurl\.com|t\.co|vorvan\.co\.in)$'
   or u !~ '^[!-~]+$' or u ~ '[<>"\\@]' or u ~* '%(00|0a|0d|5c)'
   or u ~* '(wa\.me/|whatsapp|tel:|sms:|mailto:|[?&#](phone|mobile|phone_number|mobile_number|email|whatsapp|msisdn)=)'
   or u ~ '(^|[^0-9])[6-9][0-9]{9}([^0-9]|$)'
   or u ~* '(\+91|%2b91)[ .-]?[6-9][0-9]{9}'
  then raise exception 'Use an approved corporate HTTPS application URL without personal details' using errcode='22023';
  end if;
 end if;
 new.revision:=old.revision+1;
 new.updated_by:=auth.uid();
 new.updated_at:=clock_timestamp();
 return new;
end $$;
revoke all on function private.vorvan_check_partner_url() from public,anon,authenticated;
create trigger vorvan_partner_url_guard before update on public.vorvan_partner_product_links
 for each row execute function private.vorvan_check_partner_url();

-- One latest handoff per product per applicant. No URL, query string, contact
-- data, score, decision or external application is stored in this history.
create table private.vorvan_partner_history (
 user_id uuid not null references auth.users(id) on delete cascade,
 category text not null references public.vorvan_partner_product_links(category),
 destination_host text not null,
 requested_at timestamptz not null,
 primary key(user_id,category)
);
create index vorvan_partner_history_category on private.vorvan_partner_history(category);
alter table private.vorvan_partner_history enable row level security;
revoke all on private.vorvan_partner_history from public,anon,authenticated,service_role;

-- The preview returns only the product, destination host and revision. On click,
-- recheck the session, score and version before releasing the configured URL.
create function vorvan_authz.partner_destination(product text, expected_revision bigint)
returns table(category text,destination_host text,revision bigint,application_url text)
language plpgsql volatile security definer set search_path='' as $$
declare item public.vorvan_partner_product_links%rowtype; host text;
begin
 if not coalesce(vorvan_authz.verified_applicant() and vorvan_authz.can_enquire(),false) then
  raise exception 'Verified applicant and readable score of 700 or above required' using errcode='42501';
 end if;
 select p.* into item from public.vorvan_partner_product_links p
  where p.category=product and p.application_url is not null for share;
 if not found or (expected_revision is not null and item.revision<>expected_revision) then return; end if;
 host:=lower(substring(item.application_url from '^https://([^/?#]+)'));
 if expected_revision is not null then
  insert into private.vorvan_partner_history as h(user_id,category,destination_host,requested_at)
   values(auth.uid(),item.category,host,clock_timestamp())
   on conflict on constraint vorvan_partner_history_pkey do update
   set destination_host=excluded.destination_host,requested_at=excluded.requested_at;
 end if;
 return query select item.category,host,item.revision,
  case when expected_revision is not null then item.application_url else null::text end;
end $$;
create function public.vorvan_partner_destination(product text, expected_revision bigint default null)
returns table(category text,destination_host text,revision bigint,application_url text)
language sql volatile security invoker set search_path='' as $$
 select * from vorvan_authz.partner_destination(product,expected_revision)
$$;
create function vorvan_authz.my_partner_history()
returns table(category text,destination_host text,requested_at timestamptz)
language sql stable security definer set search_path='' as $$
 select h.category,h.destination_host,h.requested_at from private.vorvan_partner_history h
 where h.user_id=(select auth.uid()) and (select vorvan_authz.verified_applicant())
 order by h.requested_at desc
$$;
create function public.vorvan_my_partner_history()
returns table(category text,destination_host text,requested_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select * from vorvan_authz.my_partner_history()
$$;
revoke all on function vorvan_authz.partner_destination(text,bigint),public.vorvan_partner_destination(text,bigint),
 vorvan_authz.my_partner_history(),public.vorvan_my_partner_history() from public,anon;
grant execute on function vorvan_authz.partner_destination(text,bigint),public.vorvan_partner_destination(text,bigint),
 vorvan_authz.my_partner_history(),public.vorvan_my_partner_history() to authenticated;

-- Restrict new staff messages, including writes through the privileged queue.
-- Keep applicant contact records, the existing status rules and audit triggers.
create function private.vorvan_check_staff_channel() returns trigger
language plpgsql security invoker set search_path='' as $$
declare body text:=lower(coalesce(new.staff_reply,''));
begin
 body:=translate(body,'০১২৩৪৫৬৭৮৯०१२३४५६७८९０１２３４５６７８９','012345678901234567890123456789');
 body:=regexp_replace(body,'(^|[^a-z0-9_.+%-])support@vorvan\.co\.in($|[^a-z0-9_.-]|\.(\s|$))','\1 \2','g');
 if body ~ '(@|whats[[:space:]-]*app|wa\.me|t\.me/|telegram|https?:|www\.|tel:|sms:|mailto:|[a-z0-9-]+\.[a-z]{2,}([ /?#,]|$)|([0-9][[:space:]().+/-]*){10})' then
  raise exception 'Use the dashboard and support@vorvan.co.in only' using errcode='22023';
 end if;
 return new;
end $$;
revoke all on function private.vorvan_check_staff_channel() from public,anon,authenticated;
create trigger vorvan_staff_channel_guard before insert or update of staff_reply on public.vorvan_customer_enquiries
 for each row execute function private.vorvan_check_staff_channel();
notify pgrst,'reload schema';
commit;
