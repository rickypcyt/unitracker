-- Rollback for 20261203120000_profiles_update_grant.sql
begin;

revoke update (username, avatar_url) on public.profiles from authenticated;
-- Only drops the policy this migration may have created
drop policy if exists "Users can update their own profile" on public.profiles;

commit;
