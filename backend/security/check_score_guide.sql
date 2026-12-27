-- Metadata only. Every field should be true after the score / guide migration.
select
 (select count(*)=2 and bool_and(relrowsecurity) from pg_class
  where oid in ('public.vorvan_ai_passes'::regclass,'private.vorvan_guide_previews'::regclass)) as pass_rls,
 not has_any_column_privilege('anon','public.vorvan_ai_passes','select,insert,update')
  and not has_any_column_privilege('authenticated','public.vorvan_ai_passes','insert,update')
  and not has_table_privilege('authenticated','public.vorvan_ai_passes','delete') as no_client_payments,
 (select count(*)=1 from pg_policies where schemaname='public' and tablename='vorvan_ai_passes'
  and cmd='SELECT' and policyname='vorvan_my_passes') as pass_read_policy,
 (select count(*)=1 from pg_policies where schemaname='public' and tablename='vorvan_customer_enquiries'
  and cmd='INSERT' and policyname='vorvan_enquiry_score_gate' and permissive='RESTRICTIVE') as enquiry_gate,
 not has_column_privilege('authenticated','public.vorvan_credit_reports','review','select')
  and not has_any_column_privilege('authenticated','public.vorvan_credit_reports','insert,update') as guide_guard,
 has_function_privilege('authenticated','public.vorvan_my_guide(integer)','execute')
  and not has_function_privilege('anon','public.vorvan_my_guide(integer)','execute') as signed_in_guide,
 not has_function_privilege('anon','public.vorvan_owner_guide_test(uuid,boolean)','execute')
  and pg_get_functiondef('vorvan_authz.owner_guide_test(uuid,boolean)'::regprocedure) like '%vorvan_authz.report_owner()%'
  and pg_get_functiondef('vorvan_authz.report_owner()'::regprocedure) like '%aal2%' as owner_mfa,
 not has_function_privilege('authenticated','public.vorvan_confirm_pdf_deletion(uuid,uuid)','execute')
  and has_function_privilege('service_role','public.vorvan_confirm_pdf_deletion(uuid,uuid)','execute') as protected_deletion,
 (select not public from storage.buckets where id='credit-reports') as bucket_still_private,
 (select count(*)=2 from pg_trigger where tgrelid='public.vorvan_customer_enquiries'::regclass
  and tgname in ('vorvan_enquiry_admin_audit_change','vorvan_new_enquiry') and tgenabled='O') as audit_and_queue;
