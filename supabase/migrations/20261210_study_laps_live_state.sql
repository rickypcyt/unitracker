-- Cross-device study sessions (src/features/session/remoteSessionSync.ts)
--
-- The running session's timer state (running/paused, start time, pauses, title) is mirrored on
-- its row so every device the user is signed in on shows the same live session. Finishing or
-- leaving the session stores { "state": null }. Rows written before this have it NULL.

alter table public.study_laps
  add column if not exists live_state jsonb;

-- Devices find the live session with: user_id = me and live_state is not null
create index if not exists study_laps_live_state_user_idx
  on public.study_laps (user_id)
  where live_state is not null and ended_at is null;

-- study_laps must be in the realtime publication (it already is if the Stats page receives live
-- updates). If not, uncomment:
-- alter publication supabase_realtime add table public.study_laps;
