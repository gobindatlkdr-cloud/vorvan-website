-- Disposable PostgreSQL after score_guide_tests.sql. No requests leave this test.
set role authenticated;
select public.test_login(2,'aal1');
do $$begin
 if has_function_privilege('anon','public.vorvan_partner_destination(text,bigint)','execute')
 or has_any_column_privilege('anon','public.vorvan_partner_product_links','select,insert,update')
 or has_column_privilege('authenticated','public.vorvan_partner_product_links','revision','update')
 or has_schema_privilege('authenticated','private','usage')
 then raise exception 'grants';end if;
 if exists(select category from public.vorvan_partner_product_links) then raise exception 'AAL1 read';end if;
 update public.vorvan_partner_product_links set application_url='https://apply.example.org/';
 if found then raise exception 'AAL1 write';end if;
 perform public.test_login(2,'aal2');
 if (select count(category) from public.vorvan_partner_product_links where application_url is null)<>5 then raise exception 'catalog';end if;
end $$;
do $$declare u text;begin
 foreach u in array array['http://example.org','https://wa.me/123','https://api.whatsapp.com/send','https://apply.example.org/?phone=9000000001',
  'https://127.0.0.1/a','https://example.org\@evil.org','https://example.org:8080','https://example.org@other.org',
  'https://localhost','https://lender.invalid','javascript:alert(1)','https://user:password@example.org','https://example.org/%0a']
 loop
  begin
   update public.vorvan_partner_product_links set application_url=u where category='personal';
   raise exception 'accepted unsafe link %',u;
  exception when invalid_parameter_value then null;end;
 end loop;
 update public.vorvan_partner_product_links set application_url='https://apply.example.org/'||category||'?source=company&campaign=test#start' where revision=0;
 if (select count(category) from public.vorvan_partner_product_links where revision=1)<>5 then raise exception 'version';end if;
 update public.vorvan_partner_product_links set application_url=null where category='personal' and revision=0;
 if found then raise exception 'stale update';end if;
 perform public.test_login(1,'aal2');
 update public.vorvan_partner_product_links set application_url=null;
 if found then raise exception 'non-owner write';end if;
 begin perform public.vorvan_partner_destination('personal',1);raise exception 'no score';exception when insufficient_privilege then null;end;
 perform public.test_login(5,'aal1');
 if exists(select application_url from public.vorvan_partner_product_links) then raise exception 'raw table';end if;
 begin perform public.vorvan_partner_destination('business',1);raise exception '699 bypass';exception when insufficient_privilege then null;end;
end $$;
reset role;
update public.vorvan_credit_reports set credit_score=700 where credit_score is not null;
set role authenticated;
do $$declare c text; info record;begin
 foreach c in array array['personal','business','short_term','credit_card','education'] loop
  select * into info from public.vorvan_partner_destination(c);
  if not found or info.category<>c or info.application_url is not null or info.destination_host<>'apply.example.org'
   or info.revision<>1 then raise exception 'preview';end if;
 end loop;
 if exists(select from public.vorvan_my_partner_history()) then raise exception 'preview wrote history';end if;
 if exists(select from public.vorvan_partner_destination('personal',0)) then raise exception 'stale clicked';end if;
 if exists(select from public.vorvan_partner_destination('unknown',1)) then raise exception 'unknown';end if;
 select * into info from public.vorvan_partner_destination('business',1);
 if not found or info.application_url<>'https://apply.example.org/business?source=company&campaign=test#start' then raise exception 'wrong link';end if;
 perform public.vorvan_partner_destination('business',1);
 if (select count(*) from public.vorvan_my_partner_history())<>1 then raise exception 'history';end if;
 perform public.test_login(1,'aal1');
 if exists(select from public.vorvan_my_partner_history()) then raise exception 'other user';end if;
 perform public.test_login(2,'aal2');
 update public.vorvan_partner_product_links set application_url=null where category='business' and revision=1;
 if not found then raise exception 'disable';end if;
 perform public.test_login(5,'aal1');
 if exists(select from public.vorvan_partner_destination('business',1)) then raise exception 'disabled link';end if;
end $$;
reset role;
update public.vorvan_credit_reports set credit_score=750 where credit_score is not null;
set role authenticated;
do $$begin
 if not exists(select from public.vorvan_partner_destination('credit_card',1)) then raise exception '750';end if;
end $$;
reset role;
do $$declare val text;begin
 foreach val in array array['WhatsApp me','wa.me/123','Contact +91 90000 00000','Call ৯০০০০০০০০০','Contact hi@example.org','https://example.org/apply']
 loop
  begin
   update public.vorvan_customer_enquiries set staff_reply=val;
   raise exception 'outside channel %',val;
  exception when invalid_parameter_value then null;end;
 end loop;
 update public.vorvan_customer_enquiries set updated_by_admin='00000000-0000-4000-8000-000000000002',staff_reply='Track the reply here or email support@vorvan.co.in.';
end $$;
select 'PASS: five products, verified owner MFA, applicant gates, private history, stale links and official replies' verdict;
