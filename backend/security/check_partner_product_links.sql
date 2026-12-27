-- Metadata and product counts only. All booleans should be true.
select
 (select count(*)=5 from public.vorvan_partner_product_links) as five_products,
 (select count(*) from public.vorvan_partner_product_links where application_url is not null) as configured,
 (select count(*)=2 and bool_and(relrowsecurity) from pg_class where oid in
  ('public.vorvan_partner_product_links'::regclass,'private.vorvan_partner_history'::regclass)) as rls_enabled,
 (select count(*)=2 and bool_and(qual like '%report_owner%') from pg_policies
  where schemaname='public' and tablename='vorvan_partner_product_links') as owner_policies,
 not has_any_column_privilege('anon','public.vorvan_partner_product_links','select,insert,update')
  and not has_function_privilege('anon','public.vorvan_partner_destination(text,bigint)','execute')
  and not has_function_privilege('anon','public.vorvan_my_partner_history()','execute') as anonymous_denied,
 has_column_privilege('authenticated','public.vorvan_partner_product_links','application_url','update')
  and not has_column_privilege('authenticated','public.vorvan_partner_product_links','revision','update')
  and not has_column_privilege('authenticated','public.vorvan_partner_product_links','category','update')
  and not has_table_privilege('authenticated','public.vorvan_partner_product_links','insert,delete') as restricted_edits,
 not has_table_privilege('authenticated','private.vorvan_partner_history','select,insert,update,delete')
  and has_function_privilege('authenticated','public.vorvan_my_partner_history()','execute') as protected_history,
 pg_get_functiondef('vorvan_authz.partner_destination(text,bigint)'::regprocedure) like '%verified_applicant()%can_enquire()%'
  and pg_get_functiondef('vorvan_authz.report_owner()'::regprocedure) like '%aal2%' as profile_score_and_mfa,
 (select count(*)=2 from pg_trigger where tgname in ('vorvan_partner_url_guard','vorvan_staff_channel_guard')
  and tgenabled='O') as guards_enabled;
