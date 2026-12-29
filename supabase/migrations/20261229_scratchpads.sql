-- =============================================================================
-- Scratchpad notes in their own private table
--
-- They lived in profiles, whose rows every signed-in user can read (friends,
-- workspace members), so anyone with an account could read everyone's notes.
--
-- The old column is renamed, not dropped: it stays as a backup nobody can read
-- through the API, and clients still on the old code get an error when saving,
-- so they keep the note on the device and upload it once they update.
-- Later, when everything is fine:
--   alter table public.profiles drop column scratchpad_backup;
-- =============================================================================

begin;

create table public.scratchpads (
  user_id uuid primary key references auth.users(id) on delete cascade,
  content text not null default ''
);

alter table public.scratchpads enable row level security;

create policy "Users can read their own scratchpad"
  on public.scratchpads for select to authenticated
  using (user_id = auth.uid());
create policy "Users can create their own scratchpad"
  on public.scratchpads for insert to authenticated
  with check (user_id = auth.uid());
create policy "Users can update their own scratchpad"
  on public.scratchpads for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.scratchpads from public, anon, authenticated;
grant select, insert, update on public.scratchpads to authenticated;

-- No edits may land in the old column between the copy and the rename
lock table public.profiles in access exclusive mode;

insert into public.scratchpads (user_id, content)
select p.id, p.scratchpad
from public.profiles p
join auth.users u on u.id = p.id
where p.scratchpad <> '';

alter table public.profiles rename column scratchpad to scratchpad_backup;

revoke select on public.profiles from public, anon, authenticated;
grant select (id, username, avatar_url, subject_colors)
  on public.profiles to authenticated;

-- Dead since admin_list_profiles() checks public.admins
drop policy if exists "Admin can read all profiles" on public.profiles;

commit;
