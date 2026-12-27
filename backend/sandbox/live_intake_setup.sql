-- Synthetic disposable Postgres CI only. Run after customer_intake_rls_tests.sql.
alter table auth.users add column email text, add column email_confirmed_at timestamptz,
 add column is_anonymous boolean default false, add column deleted_at timestamptz;
update auth.users set email_confirmed_at=now(),email=case when id::text like '%005'
 then 'applicant@invalid.example' when id::text like '%001' then 'test-a@invalid.example' else 'owner@invalid.example' end;
create table auth.sessions(id uuid primary key,user_id uuid,aal text,not_after timestamptz);
insert into auth.sessions select id,id,'aal1',null from auth.users;
create table public.vorvan_admin_acl(email text,admin_role text,enabled boolean);
insert into public.vorvan_admin_acl values ('owner@invalid.example','owner',true);
create schema storage;
create table storage.buckets (id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects (bucket_id text,name text,owner_id text,primary key(bucket_id,name));
alter table storage.objects enable row level security;
create function storage.allow_only_operation(expected text) returns boolean language sql stable
 as $$select current_setting('storage.operation',true)=expected$$;
create schema realtime;
create table realtime.messages(extension text);
alter table realtime.messages enable row level security;
create function realtime.topic() returns text language sql stable as $$select 'vorvan-owner-intake'::text$$;
create function realtime.send(jsonb,text,text,boolean) returns void language plpgsql as $$
begin
 if $1<>'{}'::jsonb or not $4 then raise exception 'Unsafe queue notification';end if;
 insert into realtime.messages values('broadcast');
end $$;
grant usage on schema storage,realtime to authenticated;
grant select,insert,update,delete on storage.objects to authenticated;
grant select on realtime.messages to authenticated;
create function public.test_login(suffix integer, assurance text) returns void language plpgsql as $$
declare who text := '00000000-0000-4000-8000-'||lpad(suffix::text,12,'0');
begin
 perform set_config('request.jwt.claim.sub',who,false);
 perform set_config('request.jwt.claims',jsonb_build_object('session_id',who,'aal',assurance,
 'email',case suffix when 5 then 'applicant@invalid.example' when 1 then 'test-a@invalid.example' else 'owner@invalid.example' end)::text,false);
end $$;
