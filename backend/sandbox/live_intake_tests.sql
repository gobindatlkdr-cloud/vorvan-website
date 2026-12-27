-- Isolated database only. Fixtures are synthetic. No real email, upload or AI request.
set role authenticated;
select public.test_login(5,'aal1');
do $$
begin
 if has_function_privilege('authenticated','public.vorvan_reserve_report(uuid,text)','execute')
 or has_table_privilege('anon','public.vorvan_credit_reports','select') then raise exception 'report grants'; end if;
 begin
  insert into public.vorvan_customer_enquiries(user_id,loan_category,enquiry_topic) values(auth.uid(),'personal','loan_information');
  raise exception 'bypassed live details';
 exception when insufficient_privilege then null; end;
 begin
  insert into public.vorvan_customer_enquiries(user_id,loan_category,enquiry_topic,enquiry_consent,loan_amount,monthly_income,employment_type,city,pin_code)
  values(auth.uid(),'credit_card','eligibility_question','manual_review_v1',1,-1,'student','Test','001111');
  raise exception 'invalid income or PIN';
 exception when check_violation then null;end;
 insert into public.vorvan_customer_enquiries(user_id,loan_category,enquiry_topic,enquiry_consent,loan_amount,monthly_income,employment_type,city,pin_code)
 select auth.uid(),category,'eligibility_question','manual_review_v1',10000,0,'student','Test Town','700001'
 from unnest(array['personal','business','short_term','education','credit_card']) category;
 if (select count(id) from public.vorvan_customer_enquiries)<>5 then raise exception 'live enquiries';end if;
 if exists(select from realtime.messages) then raise exception 'applicant can subscribe';end if;
end $$;
reset role;
update auth.users set email_confirmed_at=null where id=auth.uid();
set role authenticated;
do $$begin
 if exists(select from public.vorvan_report_quota()) then raise exception 'unconfirmed applicant'; end if;
 begin
  insert into public.vorvan_customer_enquiries(user_id,loan_category,enquiry_topic,enquiry_consent,loan_amount,monthly_income,employment_type,city,pin_code)
  values(auth.uid(),'personal','eligibility_question','manual_review_v1',1,1,'student','Test','700001');
  raise exception 'unverified enquiry';
 exception when insufficient_privilege then null;end;
end$$;
reset role;
update auth.users set email_confirmed_at=now() where id=auth.uid();
set role service_role;
do $$
declare uid uuid := '00000000-0000-4000-8000-000000000005'; rid uuid;
begin
 for i in 1..10 loop
  rid:=public.vorvan_reserve_report(uid,'pdf_review_v1');
  if rid is null then raise exception 'slot missing';end if;
 end loop;
 if public.vorvan_reserve_report(uid,'pdf_review_v1') is not null then raise exception '11th upload';end if;
 perform set_config('test.path',uid::text||'/'||rid::text||'.pdf',false);
end$$;
reset role;
set role authenticated;
select set_config('storage.operation','storage.object.upload',false);
do $$begin
 if (select used from public.vorvan_report_quota())<>10 then raise exception 'quota';end if;
 if exists(select id from public.vorvan_credit_reports) then raise exception 'pending key leaked';end if;
 begin
  insert into storage.objects values('credit-reports',auth.uid()::text||'/random.pdf',auth.uid());
  raise exception 'unreserved upload';
 exception when insufficient_privilege then null;end;
 insert into storage.objects values('credit-reports',current_setting('test.path'),auth.uid());
end$$;
reset role;
update public.vorvan_credit_reports set status='ready',review='{}' where slot=10;
set role authenticated;
select set_config('storage.operation','storage.object.get_authenticated',false);
do $$begin
 if (select count(*) from storage.objects)<>1 then raise exception 'owner of PDF cannot read';end if;
 delete from storage.objects;
 if found then raise exception 'delete bypassed quota';end if;
 perform set_config('storage.operation','storage.object.sign',false);
 if exists(select from storage.objects) then raise exception 'signed URL allowed';end if;
 perform set_config('storage.operation','storage.object.get_authenticated',false);
 perform public.test_login(1,'aal2');
 if exists(select from storage.objects) or exists(select id from public.vorvan_credit_reports)
 or exists(select id from public.vorvan_customer_enquiries where loan_category='credit_card')
 then raise exception 'different applicant reads data';end if;
 perform public.test_login(2,'aal1');
 if exists(select from storage.objects) or exists(select from realtime.messages)
 then raise exception 'MFA bypass';end if;
end$$;
reset role;
update auth.sessions set aal='aal2' where user_id=auth.uid();
set role authenticated;
select public.test_login(2,'aal2');
do $$begin
 if (select count(*) from storage.objects)<>1 or (select count(*) from realtime.messages)<>6
 then raise exception 'verified owner cannot review';end if;
end$$;
reset role;
update public.vorvan_admin_acl set enabled=false;
set role authenticated;
do $$begin
 if exists(select from storage.objects) or exists(select id from public.vorvan_credit_reports)
 then raise exception 'disabled owner sees reports';end if;
end$$;
reset role;
select 'PASS: verified intake, private owner AAL2 notifications, file isolation and ten atomic slots' as verdict;
