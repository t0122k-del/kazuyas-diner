begin;

create table if not exists public.diner_storefront_image_quota (
  month_jst date not null,
  bucket text not null,
  used integer not null default 0,
  primary key (month_jst, bucket)
);

alter table public.diner_storefront_image_quota enable row level security;
revoke all on public.diner_storefront_image_quota from public, anon, authenticated;
grant select, insert, update on public.diner_storefront_image_quota to service_role;

create or replace function public.diner_reserve_storefront_image(p_user uuid, p_live boolean, p_global_limit integer)
returns text language plpgsql set search_path = '' as $$
declare
  period date := date_trunc('month', timezone('Asia/Tokyo', clock_timestamp()))::date;
  account_bucket text := 'user:' || p_user::text || ':' || p_live::text;
  global_used integer;
  account_used integer;
begin
  insert into public.diner_storefront_image_quota (month_jst, bucket)
    values (period, 'global'), (period, account_bucket) on conflict do nothing;

  select used into strict global_used from public.diner_storefront_image_quota
    where month_jst = period and bucket = 'global' for update;
  if global_used >= p_global_limit then return 'global-limit'; end if;

  select used into strict account_used from public.diner_storefront_image_quota
    where month_jst = period and bucket = account_bucket for update;
  if account_used >= 2 then return 'account-limit'; end if;

  update public.diner_storefront_image_quota set used = used + 1
    where month_jst = period and bucket in ('global', account_bucket);
  return 'reserved';
end;
$$;

revoke all on function public.diner_reserve_storefront_image(uuid, boolean, integer) from public, anon, authenticated;
grant execute on function public.diner_reserve_storefront_image(uuid, boolean, integer) to service_role;

commit;
