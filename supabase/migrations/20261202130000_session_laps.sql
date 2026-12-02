-- =============================================================================
-- Session laps: timestamped notes inside a running study session
-- (used by StudyService.fetchSessionLaps / createSessionLap / deleteSessionLap,
-- the "lap" button in the study timer). The table was referenced by the app
-- but never created.
-- =============================================================================

begin;

create table if not exists public.session_laps (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid not null references public.study_laps(id) on delete cascade,
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  note            text not null check (char_length(note) between 1 and 1000),
  elapsed_seconds integer not null default 0 check (elapsed_seconds >= 0),
  created_at      timestamptz not null default now()
);

create index if not exists session_laps_session_id_idx on public.session_laps (session_id, elapsed_seconds);

alter table public.session_laps enable row level security;

drop policy if exists "Users can read their own session laps" on public.session_laps;
create policy "Users can read their own session laps"
  on public.session_laps for select
  using (user_id = auth.uid());

-- Only on your own sessions
drop policy if exists "Users can add laps to their own sessions" on public.session_laps;
create policy "Users can add laps to their own sessions"
  on public.session_laps for insert
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.study_laps s where s.id = session_id and s.user_id = auth.uid())
  );

drop policy if exists "Users can delete their own session laps" on public.session_laps;
create policy "Users can delete their own session laps"
  on public.session_laps for delete
  using (user_id = auth.uid());

revoke all on public.session_laps from anon;
grant select, insert, delete on public.session_laps to authenticated;

commit;
