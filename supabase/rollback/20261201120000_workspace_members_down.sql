-- Rollback for 20261201120000_workspace_members.sql
-- Restores the previous RLS policies exactly as they were (including their holes).
-- Rows deleted as duplicates are NOT restored here: use the backup_20261201 schema for that.
-- The new tables are kept (no data loss); they're simply no longer used by the old policies.
-- Only run this together with a client deploy of the previous code.

begin;

-- tasks ------------------------------------------------------------------------
drop policy if exists "tasks_select_own_or_member"             on public.tasks;
drop policy if exists "tasks_insert_own_in_editable_workspace" on public.tasks;
drop policy if exists "tasks_update_own_or_editor"             on public.tasks;
drop policy if exists "tasks_delete_own_or_owner"              on public.tasks;
drop trigger if exists tasks_lock_user_id on public.tasks;

create policy "Allow shared workspace viewers" on public.tasks for select to public
  using ((user_id = auth.uid()) or (workspace_id in (select shared_workspaces.workspace_id from public.shared_workspaces where ((shared_workspaces.received_by = auth.uid()) or (shared_workspaces.user_id = auth.uid())))));
create policy "Permitir a los usuarios actualizar sus propias tareas" on public.tasks for update to authenticated
  using ((select auth.uid() as uid) = user_id) with check (true);
create policy "Permitir a los usuarios eliminar sus propias tareas" on public.tasks for delete to authenticated
  using ((select auth.uid() as uid) = user_id);
create policy "Permitir a los usuarios insertar sus propias tareas" on public.tasks for insert to authenticated
  with check (true);
create policy "Permitir a los usuarios ver sus propias tareas" on public.tasks for select to authenticated
  using ((select auth.uid() as uid) = user_id);
create policy "Users can delete their own tasks" on public.tasks for delete to public using (user_id = auth.uid());
create policy "Users can insert their own tasks" on public.tasks for insert to public with check (user_id = auth.uid());
create policy "Users can manage their tasks" on public.tasks for all to public using (auth.uid() = user_id);
create policy "Users can update their own tasks" on public.tasks for update to public using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can update their tasks" on public.tasks for update to public using (auth.uid() = user_id);
create policy "Users can view their own tasks" on public.tasks for select to public using (user_id = auth.uid());
create policy "Users can view their tasks" on public.tasks for select to public using (auth.uid() = user_id);

-- workspaces -------------------------------------------------------------------
drop policy if exists "Members can view their workspaces"  on public.workspaces;
drop policy if exists "Owners can update their workspaces" on public.workspaces;
drop trigger if exists on_workspace_created on public.workspaces;

create policy "Users can view their own workspaces" on public.workspaces for select to public using (auth.uid() = user_id);
create policy "Allow update own workspaces" on public.workspaces for update to public using (auth.uid() = user_id);

-- friends / friend_requests ----------------------------------------------------
create policy "Users can create a friendship with themselves" on public.friends for insert to public
  with check ((auth.uid() = user1) or (auth.uid() = user2));

drop policy if exists "Users can send friend requests as themselves" on public.friend_requests;
create policy "Users can send friend requests as themselves" on public.friend_requests for insert to public
  with check (auth.uid() = from_user_id);
create policy "Users can accept or reject requests sent to them" on public.friend_requests for update to public
  using (auth.uid() = to_user_id);

-- shared_workspaces ------------------------------------------------------------
drop policy if exists "Owners can share their workspace (legacy)" on public.shared_workspaces;
drop trigger if exists sync_shared_workspace_insert on public.shared_workspaces;
drop trigger if exists sync_shared_workspace_delete on public.shared_workspaces;
drop trigger if exists sync_member_delete_to_shared on public.workspace_members;

create policy "Users can share a workspace" on public.shared_workspaces for insert to public with check (auth.uid() = shared_by);
create policy "Users can share a workspace with a friend" on public.shared_workspaces for insert to public with check (auth.uid() = shared_by);

commit;
