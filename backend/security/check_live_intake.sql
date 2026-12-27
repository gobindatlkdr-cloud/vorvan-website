-- Metadata only. No applicant rows, account details or PDF paths.
select
 (select not public and file_size_limit=5242880 and allowed_mime_types=array['application/pdf']
  from storage.buckets where id='credit-reports') as private_pdf_bucket,
 (select count(*)=6 from information_schema.columns where table_schema='public'
  and table_name='vorvan_customer_enquiries'
  and column_name in ('loan_amount','monthly_income','employment_type','city','pin_code','enquiry_consent')) as enquiry_fields,
 (select bool_and(relrowsecurity) from pg_class where oid in ('storage.objects'::regclass,
  'public.vorvan_credit_reports'::regclass,'public.vorvan_customer_enquiries'::regclass)) as rls_enabled,
 (select count(*)=2 from pg_policies where schemaname='storage' and tablename='objects'
   and policyname in ('vorvan_pdf_insert','vorvan_pdf_read')) as pdf_policies,
 (select count(*)=2 from pg_trigger where tgrelid='public.vorvan_customer_enquiries'::regclass
   and tgname in ('vorvan_enquiry_admin_audit_change','vorvan_new_enquiry') and tgenabled='O') as queue_and_audit,
 not has_column_privilege('authenticated','public.vorvan_customer_enquiries','status','update') as staff_status_guard,
 not has_column_privilege('anon','public.vorvan_credit_reports','review','select') as anonymous_denied,
 not has_function_privilege('authenticated','public.vorvan_reserve_report(uuid,text)','execute') as reservation_server_only,
 has_function_privilege('service_role','public.vorvan_reserve_report(uuid,text)','execute') as service_reservations,
 has_function_privilege('service_role','public.vyn_reserve_ai_turn()','execute') as vyn_budget,
 (select count(*)=1 from pg_policies where schemaname='realtime' and tablename='messages'
   and policyname='vorvan_owner_queue_signal') as private_queue;
