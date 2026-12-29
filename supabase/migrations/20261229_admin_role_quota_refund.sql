-- =============================================================================
-- 1. Admin role in the database (replaces the admin email in the client bundle)
-- 2. leaderboard() only for signed-in users
-- 3. AI requests can be refunded when the provider fails
--
-- Run it BEFORE deploying the code that uses it, then make yourself admin
-- (the email stays out of the repo):
--   insert into public.admins (user_id)
--   select id from auth.users where email = '<your email>';
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Admin role. A separate table and not a profiles column: users can update
--    their own profile. No policies or grants, so clients can't read or write it.
-- -----------------------------------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;
revoke all on public.admins from public, anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.admin_list_profiles()
returns table (
  id uuid,
  email text,
  username text,
  avatar_url text,
  created_at timestamptz,
  last_sign_in_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.email, p.username, p.avatar_url, p.created_at, p.last_sign_in_at
  from public.profiles p
  where public.is_admin()
  order by p.created_at desc, p.id;
$$;

-- Supabase grants EXECUTE to anon by default, so revoking from public isn't enough
revoke all on function public.is_admin()            from public, anon;
revoke all on function public.admin_list_profiles() from public, anon;
grant execute on function public.is_admin()            to authenticated;
grant execute on function public.admin_list_profiles() to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Leaderboard: same reason, anon could still call it
-- -----------------------------------------------------------------------------
revoke all on function public.leaderboard(text, int) from public, anon;
grant execute on function public.leaderboard(text, int) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. AI refunds. Each counted request gets a receipt that undoes it once. Only
--    the API sees the receipts of its requests, so users can't refund the ones
--    that worked; a receipt they get by calling consume_ai_request() themselves
--    only undoes that same call.
-- -----------------------------------------------------------------------------
create table if not exists public.ai_receipts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  day        date not null,
  month      text not null,
  created_at timestamptz not null default now()
);

create index if not exists ai_receipts_user_id_idx on public.ai_receipts (user_id);

alter table public.ai_receipts enable row level security;
revoke all on public.ai_receipts from public, anon, authenticated;

-- Same as 20261202120000_ai_usage.sql plus the receipt
create or replace function public.consume_ai_request()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid          uuid := auth.uid();
  v_row          public.ai_usage;
  v_today        date := (now() at time zone 'utc')::date;
  v_month        text := to_char(now() at time zone 'utc', 'YYYY-MM');
  v_day_limit    integer;
  v_month_limit  integer;
  v_minute_limit integer := 3;
  v_receipt      uuid;
begin
  if v_uid is null then
    return json_build_object('allowed', false, 'reason', 'not_authenticated');
  end if;

  insert into public.ai_usage (user_id) values (v_uid)
  on conflict (user_id) do nothing;

  -- Lock the row so concurrent requests cannot both pass the check
  select * into v_row from public.ai_usage where user_id = v_uid for update;

  if v_row.plan = 'pro' then
    v_day_limit := 50;
    v_month_limit := 300;
  else
    v_day_limit := 5;
    v_month_limit := 30;
  end if;

  -- Roll windows over
  if v_row.day <> v_today then
    v_row.day := v_today;
    v_row.day_count := 0;
  end if;
  if v_row.month <> v_month then
    v_row.month := v_month;
    v_row.month_count := 0;
  end if;
  if now() - v_row.minute_start >= interval '1 minute' then
    v_row.minute_start := now();
    v_row.minute_count := 0;
  end if;

  if v_row.minute_count >= v_minute_limit then
    return json_build_object('allowed', false, 'reason', 'rate_limited', 'plan', v_row.plan,
      'day_remaining', greatest(v_day_limit - v_row.day_count, 0),
      'month_remaining', greatest(v_month_limit - v_row.month_count, 0));
  end if;
  if v_row.month_count >= v_month_limit then
    return json_build_object('allowed', false, 'reason', 'monthly_limit', 'plan', v_row.plan,
      'day_remaining', 0, 'month_remaining', 0);
  end if;
  if v_row.day_count >= v_day_limit then
    return json_build_object('allowed', false, 'reason', 'daily_limit', 'plan', v_row.plan,
      'day_remaining', 0,
      'month_remaining', greatest(v_month_limit - v_row.month_count, 0));
  end if;

  update public.ai_usage set
    day          = v_row.day,
    day_count    = v_row.day_count + 1,
    month        = v_row.month,
    month_count  = v_row.month_count + 1,
    minute_start = v_row.minute_start,
    minute_count = v_row.minute_count + 1,
    total_count  = v_row.total_count + 1,
    updated_at   = now()
  where user_id = v_uid;

  -- A refund happens within the same API call, so old receipts are dead
  delete from public.ai_receipts
  where user_id = v_uid and created_at < now() - interval '15 minutes';
  insert into public.ai_receipts (user_id, day, month)
  values (v_uid, v_today, v_month)
  returning id into v_receipt;

  return json_build_object('allowed', true, 'reason', null, 'plan', v_row.plan,
    'day_remaining', v_day_limit - v_row.day_count - 1,
    'month_remaining', v_month_limit - v_row.month_count - 1,
    'receipt', v_receipt);
end;
$$;

-- Returns true if the request was given back. minute_count is left alone on
-- purpose: retries during a provider outage stay rate limited.
create or replace function public.refund_ai_request(receipt uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_receipt public.ai_receipts;
begin
  delete from public.ai_receipts r
  where r.id = refund_ai_request.receipt
    and r.user_id = auth.uid()
    and r.created_at >= now() - interval '15 minutes'
  returning * into v_receipt;

  if v_receipt.id is null then
    return false;
  end if;

  update public.ai_usage u set
    day_count   = case when u.day = v_receipt.day then greatest(u.day_count - 1, 0) else u.day_count end,
    month_count = case when u.month = v_receipt.month then greatest(u.month_count - 1, 0) else u.month_count end,
    total_count = greatest(u.total_count - 1, 0),
    updated_at  = now()
  where u.user_id = v_receipt.user_id;

  return true;
end;
$$;

revoke all on function public.consume_ai_request()    from public, anon;
revoke all on function public.refund_ai_request(uuid) from public, anon;
grant execute on function public.consume_ai_request()    to authenticated;
grant execute on function public.refund_ai_request(uuid) to authenticated;

commit;
