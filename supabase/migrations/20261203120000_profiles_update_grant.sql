-- =============================================================================
-- Let signed-in users edit their own profile (avatar + username).
--
-- Symptom: "Couldn't upload the photo. (permission denied for table profiles)".
-- The avatar file uploads to storage fine; the follow-up
--   update public.profiles set avatar_url = … where id = auth.uid()
-- fails because the `authenticated` role has no UPDATE privilege on the table
-- ("permission denied" is a GRANT problem; an RLS problem would say
-- "violates row-level security policy" or silently update 0 rows).
--
-- Only the two columns the app edits are granted (column-level), and only
-- when RLS is on, so a user can never touch someone else's row.
-- =============================================================================

begin;

do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass) then
    raise exception 'RLS is disabled on public.profiles: enable it (with select/update policies) before granting UPDATE to authenticated';
  end if;
end $$;

grant select on public.profiles to authenticated;
grant update (username, avatar_url) on public.profiles to authenticated;

-- Own-row update policy, only if the table has no UPDATE policy yet
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles' and cmd in ('UPDATE', 'ALL')
  ) then
    create policy "Users can update their own profile"
      on public.profiles for update
      to authenticated
      using (id = auth.uid())
      with check (id = auth.uid());
  end if;
end $$;

commit;
