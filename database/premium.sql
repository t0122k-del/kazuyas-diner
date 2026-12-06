begin;

create table if not exists public.diner_billing_customers (
  user_id uuid not null references auth.users(id) on delete cascade,
  live boolean not null,
  customer text not null unique,
  checkout_number bigint not null default 0,
  checkout_until timestamptz,
  primary key (user_id, live)
);

create table if not exists public.diner_premium_stores (
  user_id uuid not null references auth.users(id) on delete cascade,
  live boolean not null,
  id text not null check (id ~ '^[0-9a-f]{24}$'),
  name text not null check (char_length(name) between 1 and 100),
  genre text not null check (genre in ('chinese', 'bistro', 'cafe', 'washoku', 'izakaya', 'teppan', 'ethnic', 'yoshoku')),
  description text not null check (char_length(description) <= 200),
  month_jst date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, live, id)
);

create index if not exists diner_premium_stores_quota
  on public.diner_premium_stores (user_id, live, month_jst);

alter table public.diner_billing_customers enable row level security;
alter table public.diner_premium_stores enable row level security;
revoke all on public.diner_billing_customers, public.diner_premium_stores from anon, authenticated;
grant select, insert, update on public.diner_billing_customers to service_role;
grant select, insert on public.diner_premium_stores to service_role;

create or replace function public.diner_reserve_checkout(p_user uuid, p_live boolean)
returns jsonb language plpgsql set search_path = '' as $$
declare
  reservation public.diner_billing_customers;
  current_time_utc timestamptz := clock_timestamp();
begin
  select * into strict reservation
    from public.diner_billing_customers where user_id = p_user and live = p_live for update;
  if reservation.checkout_until is null or reservation.checkout_until <= current_time_utc then
    update public.diner_billing_customers
      set checkout_number = checkout_number + 1,
          checkout_until = current_time_utc + interval '35 minutes'
      where user_id = p_user and live = p_live returning * into reservation;
  end if;
  return jsonb_build_object(
    'number', reservation.checkout_number,
    'expires_at', floor(extract(epoch from reservation.checkout_until))
  );
end;
$$;

create or replace function public.diner_create_premium_store(
  p_user uuid, p_live boolean, p_id text, p_name text, p_genre text, p_description text
) returns jsonb language plpgsql set search_path = '' as $$
declare
  period date;
  used integer;
  existing public.diner_premium_stores;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || ':' || p_live::text, 0));
  period := date_trunc('month', timezone('Asia/Tokyo', clock_timestamp()))::date;

  select * into existing from public.diner_premium_stores
    where user_id = p_user and live = p_live and id = p_id;

  select count(*) into used from public.diner_premium_stores
    where user_id = p_user and live = p_live and month_jst = period;

  if existing.id is null then
    if used >= 2 then return jsonb_build_object('remaining', 0, 'store', null); end if;
    insert into public.diner_premium_stores (user_id, live, id, name, genre, description, month_jst)
      values (p_user, p_live, p_id, p_name, p_genre, p_description, period)
      returning * into existing;
    used := used + 1;
  end if;

  return jsonb_build_object('remaining', greatest(0, 2 - used), 'store',
    jsonb_build_object('id', existing.id, 'name', existing.name, 'genre', existing.genre, 'desc', existing.description));
end;
$$;

revoke all on function public.diner_reserve_checkout(uuid, boolean) from public, anon, authenticated;
revoke all on function public.diner_create_premium_store(uuid, boolean, text, text, text, text) from public, anon, authenticated;
grant execute on function public.diner_reserve_checkout(uuid, boolean) to service_role;
grant execute on function public.diner_create_premium_store(uuid, boolean, text, text, text, text) to service_role;

commit;
