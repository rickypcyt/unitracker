-- =============================================================================
-- AI usage quotas
--
-- One row per user that tracks how many AI requests they have made, plus the
-- plan that decides their limits. Users can READ their own row but never write
-- it: the only way to change the counters is consume_ai_request(), a
-- SECURITY DEFINER function that checks and increments atomically. The plan
-- column is only changed by an admin / the future Stripe webhook (service role).
-- =============================================================================

begin;

create table if not exists public.ai_usage (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  plan           text not null default 'free' check (plan in ('free', 'pro')),
  day            date not null default (now() at time zone 'utc')::date,
  day_count      integer not null default 0,
  month          text not null default to_char(now() at time zone 'utc', 'YYYY-MM'),
  month_count    integer not null default 0,
  minute_start   timestamptz not null default now(),
  minute_count   integer not null default 0,
  total_count    integer not null default 0,
  updated_at     timestamptz not null default now()
);

alter table public.ai_usage enable row level security;

drop policy if exists "Users can read their own AI usage" on public.ai_usage;
create policy "Users can read their own AI usage"
  on public.ai_usage for select
  using (user_id = auth.uid());

-- No insert/update/delete policies: clients cannot touch the counters or plan.
revoke insert, update, delete on public.ai_usage from anon, authenticated;

-- -----------------------------------------------------------------------------
-- consume_ai_request(): check limits for the calling user and, if allowed,
-- count one request. Returns json:
--   { allowed, reason, plan, day_remaining, month_remaining }
-- reason is one of: null, 'not_authenticated', 'rate_limited',
--                   'daily_limit', 'monthly_limit'
-- -----------------------------------------------------------------------------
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

  return json_build_object('allowed', true, 'reason', null, 'plan', v_row.plan,
    'day_remaining', v_day_limit - v_row.day_count - 1,
    'month_remaining', v_month_limit - v_row.month_count - 1);
end;
$$;

revoke all on function public.consume_ai_request() from public, anon;
grant execute on function public.consume_ai_request() to authenticated;

commit;
