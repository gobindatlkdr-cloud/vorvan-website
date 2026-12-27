-- Throwaway PostgreSQL only. Depends on the isolated intake fixtures and migrations.
grant usage on schema storage to service_role;
grant select on storage.objects to service_role;
update public.vorvan_admin_acl set enabled=true;
create function public.check_route(expected boolean) returns void language plpgsql security invoker as $$
begin
 begin
  insert into public.vorvan_customer_enquiries(user_id,loan_category,enquiry_topic,enquiry_consent,loan_amount,monthly_income,employment_type,city,pin_code)
    values(auth.uid(),'personal','eligibility_question','manual_review_v1',1000,0,'student','Test','700001');
  if not expected then raise exception 'score block bypassed';end if;
 exception when insufficient_privilege then if expected then raise exception 'unexpected block';end if; end;
end $$;
set role authenticated;
select public.test_login(5,'aal1');
select public.check_route(false);
do $$
begin
 if has_column_privilege('authenticated','public.vorvan_credit_reports','review','select')
  or has_column_privilege('authenticated','public.vorvan_credit_reports','credit_score','update')
  or has_table_privilege('authenticated','public.vorvan_ai_passes','insert,update,delete')
  or has_table_privilege('anon','public.vorvan_ai_passes','select')
  or has_function_privilege('anon','public.vorvan_my_guide(integer)','execute') then raise exception 'client grant';end if;
 if (select jsonb_array_length(guide->'reports')<>0 from public.vorvan_my_guide(1)) then raise exception 'paging';end if;
 if public.vorvan_guide_access()->>'tier'<>'0' then raise exception 'unscored';end if;
 begin
  perform public.vorvan_owner_guide_test(auth.uid(),true);
  raise exception 'self unlock';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Synthetic latest score + a file. Older rows are not silently grandfathered into loan access.
insert into public.vorvan_credit_reports(id,user_id,created_at,week_start,slot,consent_version,status,credit_score,factors,review)
 values('10000000-0000-4000-8000-000000000001',auth.uid(),now()+interval '1 second',current_date-14,1,
  'score_guide_v2','ready',699,array['Overdue/DPD Entries Detected'],'{"steps":["private plan"]}');
insert into storage.objects values('credit-reports',auth.uid()::text||'/10000000-0000-4000-8000-000000000001.pdf',auth.uid());
set role authenticated;
select public.check_route(false);
do $$declare state jsonb;begin
 select guide into state from public.vorvan_my_guide();
 if state->>'tier'<>'1' or state->>'price'<>'19' or state::text like '%private plan%' then raise exception 'leaked first guide';end if;
 perform public.test_login(2,'aal1');
 begin perform public.vorvan_owner_guide_test('00000000-0000-4000-8000-000000000005',true);
  raise exception 'owner without MFA';exception when insufficient_privilege then null;end;
 perform public.test_login(2,'aal2');
 perform public.vorvan_owner_guide_test('00000000-0000-4000-8000-000000000005',true);
 perform public.test_login(5,'aal1');
 select guide into state from public.vorvan_my_guide();
 if state->>'test_access'<>'true' or state::text not like '%private plan%' then raise exception 'test access';end if;
 perform public.check_route(false);
 perform public.test_login(2,'aal2');
 perform public.vorvan_owner_guide_test('00000000-0000-4000-8000-000000000005',false);
 perform public.test_login(5,'aal1');
 select guide into state from public.vorvan_my_guide();
 if state::text like '%private plan%' or state->>'price'<>'19' then raise exception 'revocation or pricing';end if;
end $$;
reset role;
update public.vorvan_credit_reports set credit_score=700 where credit_score is not null;
set role authenticated;
select public.check_route(true);
do $$begin
 if public.vorvan_guide_access()->>'tier'<>'2' then raise exception '700';end if;
end $$;
reset role;
update public.vorvan_credit_reports set credit_score=749 where credit_score is not null;
set role authenticated;
select public.check_route(true);
do $$begin
 if (select guide::text like '%private plan%' from public.vorvan_my_guide()) then raise exception '749';end if;
end $$;
reset role;
update public.vorvan_credit_reports set credit_score=750 where credit_score is not null;
set role authenticated;
select public.check_route(true);
do $$begin
 if (select guide::text not like '%private plan%' or guide->>'tier'<>'3' from public.vorvan_my_guide()) then raise exception '750';end if;
end $$;
reset role;
update public.vorvan_credit_reports set credit_score=699 where credit_score is not null;
set role service_role;
do $$declare applicant uuid := '00000000-0000-4000-8000-000000000005';begin
 if public.vorvan_confirm_pdf_deletion(applicant,'10000000-0000-4000-8000-000000000001') then raise exception 'false deletion';end if;
 insert into public.vorvan_ai_passes(user_id,pass_type,gateway_order_id)
  values(applicant,'starter_19','synthetic1'),(applicant,'renewal_29','synthetic2');
 begin update public.vorvan_ai_passes set amount_paid=29,payment_status='paid' where gateway_order_id='synthetic2';
  raise exception 'renewal before starter';exception when raise_exception then if sqlerrm<>'wrong pass type' then raise;end if;end;
 begin update public.vorvan_ai_passes set amount_paid=1,payment_status='paid' where gateway_order_id='synthetic1';
  raise exception 'underpayment';exception when check_violation then null;end;
 update public.vorvan_ai_passes set amount_paid=19,payment_status='paid' where gateway_order_id='synthetic1';
 begin update public.vorvan_ai_passes set amount_paid=29,payment_status='paid' where gateway_order_id='synthetic2';
  raise exception 'overlap';exception when raise_exception then if sqlerrm<>'pass already active' then raise;end if;end;
end $$;
reset role;
set role authenticated;
select public.check_route(false);
do $$begin
 if (select guide::text not like '%private plan%' from public.vorvan_my_guide())
  or not exists(select from public.vorvan_ai_passes where expires_at-starts_at=interval '168 hours')
 then raise exception 'paid pass';end if;
 perform public.test_login(1,'aal1');
 if exists(select from public.vorvan_ai_passes) or (select guide::text like '%private plan%' from public.vorvan_my_guide()) then raise exception 'different user';end if;
 perform public.test_login(5,'aal1');
end $$;
reset role;
-- Fixture-only time travel. Storage API is mocked by its in-memory table.
alter table public.vorvan_ai_passes disable trigger vorvan_pass_state;
update public.vorvan_ai_passes set starts_at=now()-interval '8 days',expires_at=now()-interval '1 day' where gateway_order_id='synthetic1';
alter table public.vorvan_ai_passes enable trigger vorvan_pass_state;
delete from storage.objects where name like '%10000000-0000-4000-8000-000000000001.pdf';
set role service_role;
do $$begin
 if not public.vorvan_confirm_pdf_deletion('00000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001') then raise exception 'deletion pending';end if;
end $$;
reset role;
set role authenticated;
select public.check_route(false);
do $$begin
 if (select guide->>'pass_type'<>'renewal_29' or guide->>'price'<>'29' or guide::text like '%private plan%'
  or guide#>>'{reports,0,pdf_deleted_at}' is null from public.vorvan_my_guide()) then raise exception 'expiry, deletion or renewal';end if;
end $$;
reset role;
set role service_role;
update public.vorvan_ai_passes set amount_paid=29,payment_status='paid' where gateway_order_id='synthetic2';
reset role;
select 'PASS: score boundaries, verified MFA test access, private details, pass expiry, pricing and PDF deletion' as verdict;
