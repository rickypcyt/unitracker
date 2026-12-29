-- =============================================================================
-- 1. Feedback sent from the app
-- 2. Usage events: AI use, AI limits reached, shares, days active
-- 3. Referrals: which sign-ups came from a shared link
-- 4. Weekly summary email: who gets it, unsubscribe
-- 5. Delete my own account
-- 6. Numbers for the admin dashboard
--
-- Run it after 20261229_admin_role_quota_refund.sql (needs is_admin()) and
-- BEFORE deploying the code that uses it.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Feedback. kind 'question' is the single question asked after the third
--    session: one row per user, message null = closed without answering.
-- -----------------------------------------------------------------------------
create table public.feedback (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('message', 'question')),
  message    text check (char_length(message) between 1 and 2000),
  page       text check (char_length(page) <= 200),
  created_at timestamptz not null default now(),
  check (kind = 'question' or message is not null)
);

create unique index feedback_one_question_per_user on public.feedback (user_id) where kind = 'question';
create index feedback_user_id_idx on public.feedback (user_id, created_at);

-- Only through the functions below
alter table public.feedback enable row level security;
revoke all on public.feedback from public, anon, authenticated;

create or replace function public.submit_feedback(p_kind text, p_message text, p_page text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if (select count(*) from public.feedback
      where user_id = v_uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too_many_messages' using errcode = 'P0001';
  end if;

  insert into public.feedback (user_id, kind, message, page)
  values (v_uid, p_kind, nullif(trim(p_message), ''), left(p_page, 200))
  on conflict do nothing;
end;
$$;

-- True once the user has finished three sessions and hasn't been asked yet
create or replace function public.should_ask_feedback()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and not exists (select 1 from public.feedback where user_id = auth.uid() and kind = 'question')
    and (select count(*) from public.study_laps where user_id = auth.uid() and ended_at is not null) >= 3;
$$;

-- -----------------------------------------------------------------------------
-- 2. Usage events. Only counts, never content.
-- -----------------------------------------------------------------------------
create table public.usage_events (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  event      text not null check (event in ('active_day', 'ai_request', 'ai_limit', 'share')),
  source     text check (char_length(source) <= 60),
  day        date not null default (now() at time zone 'utc')::date,
  created_at timestamptz not null default now()
);

create unique index usage_events_one_active_day on public.usage_events (user_id, day) where event = 'active_day';
create index usage_events_event_day_idx on public.usage_events (event, day);
create index usage_events_user_day_idx on public.usage_events (user_id, day);

alter table public.usage_events enable row level security;
revoke all on public.usage_events from public, anon, authenticated;

create or replace function public.track_usage(p_event text, p_source text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return; end if;
  -- Nobody gets here by using the app: stops one account from filling the table
  if (select count(*) from public.usage_events
      where user_id = v_uid and day = (now() at time zone 'utc')::date) >= 300 then
    return;
  end if;
  insert into public.usage_events (user_id, event, source)
  values (v_uid, p_event, left(p_source, 60))
  on conflict do nothing;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Referrals. Shared links carry ?ref=u-<first 12 hex digits of the user id>.
-- -----------------------------------------------------------------------------
create table public.referrals (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  referrer_id uuid references auth.users(id) on delete set null,
  ref         text,
  source      text,
  campaign    text,
  created_at  timestamptz not null default now()
);

create index referrals_referrer_id_idx on public.referrals (referrer_id);

alter table public.referrals enable row level security;
revoke all on public.referrals from public, anon, authenticated;

create or replace function public.record_referral(p_ref text, p_source text, p_campaign text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  v_referrer uuid;
begin
  -- New accounts only: an existing user opening a link is not a sign-up
  if not exists (select 1 from auth.users where id = v_uid and created_at > now() - interval '1 day') then
    return;
  end if;

  if p_ref ~ '^u-[0-9a-f]{12}$' then
    select u.id into v_referrer
    from auth.users u
    where left(replace(u.id::text, '-', ''), 12) = substr(p_ref, 3)
      and u.id <> v_uid
    limit 1;
  end if;

  insert into public.referrals (user_id, referrer_id, ref, source, campaign)
  values (v_uid, v_referrer, left(p_ref, 120), left(p_source, 120), left(p_campaign, 120))
  on conflict (user_id) do nothing;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Weekly summary. On by default; no row means "on, never sent".
-- -----------------------------------------------------------------------------
create table public.email_preferences (
  user_id             uuid primary key references auth.users(id) on delete cascade,
  weekly_summary      boolean not null default true,
  unsubscribe_token   uuid not null unique default gen_random_uuid(),
  last_weekly_sent_at timestamptz
);

alter table public.email_preferences enable row level security;
create policy "Users can read their own email preferences"
  on public.email_preferences for select to authenticated
  using (user_id = auth.uid());
revoke all on public.email_preferences from public, anon, authenticated;
grant select (user_id, weekly_summary) on public.email_preferences to authenticated;

create or replace function public.set_weekly_summary(p_enabled boolean)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.email_preferences (user_id, weekly_summary)
  values (auth.uid(), p_enabled)
  on conflict (user_id) do update set weekly_summary = excluded.weekly_summary;
$$;

-- The link in the email works without signing in: the token is the credential
create or replace function public.unsubscribe_weekly(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.email_preferences set weekly_summary = false where unsubscribe_token = p_token;
  return found;
end;
$$;

-- Picks users who are due, marks them as sent and returns their week. Marking
-- first means two runs can't email the same person twice; the API gives the
-- mark back with release_weekly_summaries() if the sending fails.
-- Only users who did something this week: nobody gets an email full of zeros.
create or replace function public.claim_weekly_summaries(p_limit integer default 100)
returns json
language sql
security definer
set search_path = public
as $$
  with laps as (
    select
      l.user_id,
      coalesce(l.started_at, l.created_at)::date as day,
      coalesce(l.pomodoros_completed, 0) as pomodoros,
      case
        when l.duration::text ~ '^\d+(\.\d+)?$' then l.duration::text::numeric
        when l.duration::text ~ '^\d+:\d+:\d+(\.\d+)?$' then
          split_part(l.duration::text, ':', 1)::numeric * 3600
          + split_part(l.duration::text, ':', 2)::numeric * 60
          + split_part(l.duration::text, ':', 3)::numeric
        else 0
      end as secs
    from public.study_laps l
    where l.ended_at is not null
      and coalesce(l.started_at, l.created_at) between now() - interval '7 days' and now()
  ),
  -- Same sanity cap as landing_stats(). Each session stores the day's running
  -- pomodoro count, so a day is worth its highest value, not the sum.
  study_days as (
    select user_id, day, sum(secs) as secs, max(pomodoros) as pomodoros
    from laps where secs > 0 and secs <= 43200
    group by user_id, day
  ),
  study as (
    select user_id, sum(secs)::bigint as secs, sum(pomodoros)::bigint as pomodoros
    from study_days group by user_id
  ),
  done_tasks as (
    select user_id, count(*) as n from public.tasks
    where completed and completed_at::timestamptz >= now() - interval '7 days'
    group by user_id
  ),
  done_habits as (
    select user_id, count(*) as n from public.habit_completions
    where completed and completion_date::date > current_date - 7
    group by user_id
  ),
  due as (
    select u.id, u.email
    from auth.users u
    left join public.email_preferences e on e.user_id = u.id
    where u.email is not null
      and u.email_confirmed_at is not null
      and coalesce(e.weekly_summary, true)
      and (e.last_weekly_sent_at is null or e.last_weekly_sent_at < now() - interval '4 days')
      and (exists (select 1 from study s where s.user_id = u.id)
        or exists (select 1 from done_tasks t where t.user_id = u.id)
        or exists (select 1 from done_habits h where h.user_id = u.id))
    order by u.id
    limit least(greatest(p_limit, 1), 100)
  ),
  claimed as (
    insert into public.email_preferences as e (user_id, last_weekly_sent_at)
    select id, now() from due
    on conflict (user_id) do update set last_weekly_sent_at = excluded.last_weekly_sent_at
      where e.weekly_summary
        and (e.last_weekly_sent_at is null or e.last_weekly_sent_at < now() - interval '4 days')
    returning e.user_id, e.unsubscribe_token
  ),
  -- Longest run of consecutive days of any single habit
  habit_days as (
    select distinct c.user_id, c.habit_id, c.completion_date::date as day
    from public.habit_completions c
    join claimed on claimed.user_id = c.user_id
    where c.completed
  ),
  habit_runs as (
    select user_id, habit_id,
      day - (row_number() over (partition by user_id, habit_id order by day))::integer as run
    from habit_days
  ),
  streaks as (
    select user_id, max(n) as days
    from (select user_id, count(*) as n from habit_runs group by user_id, habit_id, run) r
    group by user_id
  )
  select coalesce(json_agg(json_build_object(
    'user_id',           claimed.user_id,
    'email',             due.email,
    'username',          p.username,
    'unsubscribe_token', claimed.unsubscribe_token,
    'study_seconds',     coalesce(study.secs, 0),
    'pomodoros',         coalesce(study.pomodoros, 0),
    'tasks',             coalesce(done_tasks.n, 0),
    'habits',            coalesce(done_habits.n, 0),
    'streak',            coalesce(streaks.days, 0)
  )), '[]'::json)
  from claimed
  join due on due.id = claimed.user_id
  left join public.profiles p on p.id = claimed.user_id
  left join study       on study.user_id = claimed.user_id
  left join done_tasks  on done_tasks.user_id = claimed.user_id
  left join done_habits on done_habits.user_id = claimed.user_id
  left join streaks     on streaks.user_id = claimed.user_id;
$$;

create or replace function public.release_weekly_summaries(p_user_ids uuid[])
returns void
language sql
security definer
set search_path = public
as $$
  update public.email_preferences set last_weekly_sent_at = null where user_id = any (p_user_ids);
$$;

-- -----------------------------------------------------------------------------
-- 5. Delete my account. Explicit deletes because the tables created from the
--    dashboard may not cascade from auth.users. All or nothing: any error rolls
--    the whole thing back. The avatar files are removed by /api/delete-account.
-- -----------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  delete from public.session_tasks
  where session_id in (select id from public.study_laps where user_id = v_uid)
     or task_id in (select id from public.tasks where user_id = v_uid);
  delete from public.study_laps        where user_id = v_uid;
  delete from public.habit_completions where user_id = v_uid;
  delete from public.habits            where user_id = v_uid;
  delete from public.journal_notes     where user_id = v_uid;
  delete from public.notes             where user_id = v_uid;
  delete from public.pinned_columns    where user_id = v_uid;
  delete from public.tasks             where user_id = v_uid;
  delete from public.friend_requests   where v_uid in (from_user_id, to_user_id);
  delete from public.friends           where v_uid in (user1, user2);
  if to_regclass('public.shared_workspaces') is not null then
    delete from public.shared_workspaces
    where v_uid in (shared_by, received_by, user_id)
       or workspace_id in (select id from public.workspaces where user_id = v_uid);
  end if;
  delete from public.workspace_members where user_id = v_uid;
  delete from public.workspaces        where user_id = v_uid;
  delete from public.profiles          where id = v_uid;
  -- Cascades to everything that references auth.users
  delete from auth.users               where id = v_uid;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Admin dashboard
-- -----------------------------------------------------------------------------
create or replace function public.admin_growth()
returns json
language sql
stable
security definer
set search_path = public
as $$
  with ev as (
    select * from public.usage_events
    where day > (now() at time zone 'utc')::date - 30
  ),
  -- "Came back" = active between day 7 and day 13 after signing up. Only
  -- accounts created since active days are recorded and at least 14 days ago.
  cohort as (
    select u.id, (u.created_at at time zone 'utc')::date as joined
    from auth.users u
    where (u.created_at at time zone 'utc')::date
      between (select min(day) from public.usage_events where event = 'active_day')
          and (now() at time zone 'utc')::date - 14
  )
  select case when public.is_admin() then json_build_object(
    'ai_requests',    (select count(*) from ev where event = 'ai_request'),
    'ai_users',       (select count(distinct user_id) from ev where event = 'ai_request'),
    'ai_limit_hits',  (select count(*) from ev where event = 'ai_limit' and source <> 'rate_limited'),
    'ai_limit_users', (select count(distinct user_id) from ev where event = 'ai_limit' and source <> 'rate_limited'),
    'signups',        (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'd7_cohort',      (select count(*) from cohort),
    'd7_returned',    (select count(*) from cohort c where exists (
                        select 1 from public.usage_events e
                        where e.user_id = c.id and e.event = 'active_day'
                          and e.day between c.joined + 7 and c.joined + 13)),
    'shares',         (select coalesce(json_agg(s), '[]'::json) from (
                        select coalesce(source, 'other') as source, count(*) as count
                        from ev where event = 'share' group by 1 order by 2 desc) s),
    'referrals',      (select coalesce(json_agg(r), '[]'::json) from (
                        select coalesce(source, ref, 'other') as source, count(*) as count
                        from public.referrals where created_at > now() - interval '30 days'
                        group by 1 order by 2 desc) r)
  ) end;
$$;

create or replace function public.admin_list_feedback()
returns table (
  id uuid,
  kind text,
  message text,
  page text,
  created_at timestamptz,
  username text,
  email text
)
language sql
stable
security definer
set search_path = public
as $$
  select f.id, f.kind, f.message, f.page, f.created_at, p.username, p.email
  from public.feedback f
  left join public.profiles p on p.id = f.user_id
  where public.is_admin() and f.message is not null
  order by f.created_at desc
  limit 200;
$$;

-- -----------------------------------------------------------------------------
-- Grants. Supabase grants EXECUTE to anon and authenticated by default.
-- -----------------------------------------------------------------------------
revoke all on function public.submit_feedback(text, text, text)  from public, anon;
revoke all on function public.should_ask_feedback()              from public, anon;
revoke all on function public.track_usage(text, text)            from public, anon;
revoke all on function public.record_referral(text, text, text)  from public, anon;
revoke all on function public.set_weekly_summary(boolean)        from public, anon;
revoke all on function public.unsubscribe_weekly(uuid)           from public;
revoke all on function public.delete_my_account()                from public, anon;
revoke all on function public.admin_growth()                     from public, anon;
revoke all on function public.admin_list_feedback()              from public, anon;
revoke all on function public.claim_weekly_summaries(integer)    from public, anon, authenticated;
revoke all on function public.release_weekly_summaries(uuid[])   from public, anon, authenticated;

grant execute on function public.submit_feedback(text, text, text) to authenticated;
grant execute on function public.should_ask_feedback()             to authenticated;
grant execute on function public.track_usage(text, text)           to authenticated;
grant execute on function public.record_referral(text, text, text) to authenticated;
grant execute on function public.set_weekly_summary(boolean)       to authenticated;
grant execute on function public.unsubscribe_weekly(uuid)          to anon, authenticated;
grant execute on function public.delete_my_account()               to authenticated;
grant execute on function public.admin_growth()                    to authenticated;
grant execute on function public.admin_list_feedback()             to authenticated;
grant execute on function public.claim_weekly_summaries(integer)   to service_role;
grant execute on function public.release_weekly_summaries(uuid[])  to service_role;

commit;
