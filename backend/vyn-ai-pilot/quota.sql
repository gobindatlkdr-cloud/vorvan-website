create table if not exists public.vyn_ai_usage (
 id integer primary key check(id=1),
 day_key date not null, month_key date not null,
 day_count integer not null check(day_count>=0), month_count integer not null check(month_count>=0)
);
alter table public.vyn_ai_usage enable row level security;
revoke all on table public.vyn_ai_usage from public, anon, authenticated;
grant select,insert,update on table public.vyn_ai_usage to service_role;
create or replace function public.vyn_reserve_ai_turn() returns boolean
language plpgsql security invoker set search_path='' as $$
declare d date := (now() at time zone 'UTC')::date;
 m date := date_trunc('month',d::timestamp)::date;
begin
 insert into public.vyn_ai_usage(id,day_key,month_key,day_count,month_count) values(1,d,m,0,0) on conflict(id) do nothing;
 update public.vyn_ai_usage set day_count=case when day_key=d then day_count+1 else 1 end,
 month_count=case when month_key=m then month_count+1 else 1 end, day_key=d,month_key=m
 where id=1 and (day_key<>d or day_count<12) and (month_key<>m or month_count<240);
 return found;
end; $$;
revoke all on function public.vyn_reserve_ai_turn() from public,anon,authenticated;
grant execute on function public.vyn_reserve_ai_turn() to service_role;