-- Optional read-only check for vorvan-dev-india. No schema or data changes.
-- Expect both RLS flags, phone_required, one_profile_per_user and can_insert_phone
-- to be true. All can_change_*, can_delete_* and anon_* flags should be false.
-- The phone check stores 10 national digits. The UI displays +91.
select p.relrowsecurity as profile_rls,
       e.relrowsecurity as enquiry_rls,
       a.attnotnull as phone_required,
       format_type(a.atttypid,a.atttypmod) as phone_type,
       (select pg_get_constraintdef(oid) from pg_constraint
        where conrelid=p.oid and conname='vorvan_customer_intake_profiles_phone_check') as phone_format,
       exists(select 1 from pg_constraint k join pg_attribute u
              on u.attrelid=k.conrelid and u.attname='user_id'
              where k.conrelid=p.oid and k.contype='p' and k.conkey=array[u.attnum]) as one_profile_per_user,
       has_column_privilege('authenticated',p.oid,'phone','INSERT') as can_insert_phone,
       has_column_privilege('authenticated',p.oid,'phone','UPDATE') as can_change_phone,
       has_column_privilege('authenticated',p.oid,'email','UPDATE') as can_change_email,
       has_column_privilege('authenticated',p.oid,'user_id','UPDATE') as can_change_owner,
       has_table_privilege('authenticated',p.oid,'DELETE') as can_delete_profile,
       has_column_privilege('anon',p.oid,'phone','INSERT') as anon_insert_phone,
       has_column_privilege('authenticated',e.oid,'status','UPDATE') as can_change_enquiry_status,
       has_column_privilege('authenticated',e.oid,'staff_reply','UPDATE') as can_change_staff_reply,
       (select with_check from pg_policies where schemaname='public'
          and tablename=p.relname and policyname='vorvan_intake_customer_own_insert') as insert_check
from pg_class p
join pg_attribute a on a.attrelid=p.oid and a.attname='phone'
cross join pg_class e
where p.oid='public.vorvan_customer_intake_profiles'::regclass
  and e.oid='public.vorvan_customer_enquiries'::regclass;
