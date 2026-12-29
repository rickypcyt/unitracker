-- =============================================================================
-- Hide profiles.email (and last_sign_in_at, full_name…) from other users
--
-- 20261203120000_profiles_update_grant.sql granted SELECT on the whole table,
-- which undid the column-level grants of 20261124_profiles_rls.sql. Users need
-- to read other people's rows (friends, members), so the columns are the limit.
--
-- The app never reads these columns: your own email comes from the auth
-- session, and the admin list goes through admin_list_profiles().
-- A new profiles column is unreadable by the app until it is granted here.
-- =============================================================================

begin;

alter table public.profiles add column if not exists subject_colors jsonb;

-- Revoking the table privilege also drops every column-level SELECT
revoke select on public.profiles from public, anon, authenticated;
grant select (id, username, avatar_url, scratchpad, subject_colors)
  on public.profiles to authenticated;

commit;
