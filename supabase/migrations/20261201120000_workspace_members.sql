-- =============================================================================
-- Workspace members, invites and friend RPCs
--
-- Replaces the pairwise `shared_workspaces` model with real membership:
--   * workspace_members  : who belongs to a workspace and with which role
--   * workspace_invites  : shareable join links (UI comes in a later step)
--   * RLS on tasks/workspaces is now based on membership
--   * friend requests / friendships go through atomic SECURITY DEFINER RPCs
--
-- Also closes these holes in the previous policies:
--   * tasks INSERT/UPDATE had `with check (true)`: any user could create tasks
--     for another user or reassign a task's owner.
--   * shared_workspaces INSERT only checked shared_by = auth.uid(), so anyone
--     knowing a workspace id could "share" it with themselves and read its tasks.
--   * friends INSERT let a user create a friendship with anyone, no request needed.
--
-- `shared_workspaces` is kept (read-only in practice) and synced into
-- workspace_members so cached PWA clients keep working. Drop it in a later
-- migration once every client is on the new code.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         text not null default 'editor' check (role in ('owner', 'editor', 'viewer')),
  joined_at    timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index if not exists workspace_members_user_id_idx on public.workspace_members (user_id);

create table if not exists public.workspace_invites (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  token        text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_by   uuid references auth.users(id) on delete set null,
  role         text not null default 'editor' check (role in ('editor', 'viewer')),
  expires_at   timestamptz default (now() + interval '14 days'),
  max_uses     integer check (max_uses is null or max_uses > 0),
  uses         integer not null default 0,
  revoked_at   timestamptz,
  created_at   timestamptz not null default now()
);

create index if not exists workspace_invites_workspace_id_idx on public.workspace_invites (workspace_id);

-- -----------------------------------------------------------------------------
-- 2. Data cleanup + backfill
-- -----------------------------------------------------------------------------

-- Duplicate pending friend requests (either direction) -> keep the oldest.
delete from public.friend_requests fr
using public.friend_requests older
where fr.status = 'pending'
  and older.status = 'pending'
  and least(fr.from_user_id, fr.to_user_id) = least(older.from_user_id, older.to_user_id)
  and greatest(fr.from_user_id, fr.to_user_id) = greatest(older.from_user_id, older.to_user_id)
  and (coalesce(older.created_at, 'epoch'::timestamptz), older.id)
    < (coalesce(fr.created_at, 'epoch'::timestamptz), fr.id);

-- Duplicate friendships (either column order) -> keep the oldest.
delete from public.friends f
using public.friends older
where least(f.user1, f.user2) = least(older.user1, older.user2)
  and greatest(f.user1, f.user2) = greatest(older.user1, older.user2)
  and (coalesce(older.created_at, 'epoch'::timestamptz), older.id)
    < (coalesce(f.created_at, 'epoch'::timestamptz), f.id);

create unique index if not exists friend_requests_one_pending_per_pair
  on public.friend_requests (least(from_user_id, to_user_id), greatest(from_user_id, to_user_id))
  where status = 'pending';

create unique index if not exists friends_unordered_pair
  on public.friends (least(user1, user2), greatest(user1, user2));

alter table public.friend_requests
  drop constraint if exists friend_requests_not_self;
alter table public.friend_requests
  add constraint friend_requests_not_self check (from_user_id <> to_user_id) not valid;

-- Every workspace owner is a member.
insert into public.workspace_members (workspace_id, user_id, role, joined_at)
select w.id, w.user_id, 'owner', coalesce(w.created_at, now())
from public.workspaces w
on conflict do nothing;

-- Existing shares become editor memberships. Only shares made by the actual
-- owner are migrated: anything else was created through the old INSERT hole.
insert into public.workspace_members (workspace_id, user_id, role, joined_at)
select distinct on (sw.workspace_id, coalesce(sw.received_by, sw.user_id))
       sw.workspace_id,
       coalesce(sw.received_by, sw.user_id),
       'editor',
       coalesce(sw.created_at, now())
from public.shared_workspaces sw
join public.workspaces w on w.id = sw.workspace_id
where coalesce(sw.received_by, sw.user_id) is not null
  and coalesce(sw.received_by, sw.user_id) <> w.user_id
  and sw.shared_by = w.user_id
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 3. Helper functions (SECURITY DEFINER so policies don't recurse through RLS)
-- -----------------------------------------------------------------------------

-- Workspace ids the current user belongs to with at least `min_role`.
create or replace function public.my_workspace_ids(min_role text default 'viewer')
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select m.workspace_id
  from public.workspace_members m
  where m.user_id = (select auth.uid())
    and case min_role
          when 'owner'  then m.role = 'owner'
          when 'editor' then m.role in ('owner', 'editor')
          else true
        end;
$$;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friends f
    where least(f.user1, f.user2) = least(a, b)
      and greatest(f.user1, f.user2) = greatest(a, b)
  );
$$;

-- Internal: not callable by clients (see grants below).
create or replace function public.ensure_friendship(a uuid, b uuid)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.friends (user1, user2)
  select least(a, b), greatest(a, b)
  where a <> b
  on conflict do nothing;
$$;

-- -----------------------------------------------------------------------------
-- 4. Triggers
-- -----------------------------------------------------------------------------

-- New workspace -> its creator becomes the owner member.
create or replace function public.handle_new_workspace()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.workspace_members (workspace_id, user_id, role)
  values (new.id, new.user_id, 'owner')
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_workspace_created on public.workspaces;
create trigger on_workspace_created
  after insert on public.workspaces
  for each row execute function public.handle_new_workspace();

-- A task's author can never be changed from the client.
create or replace function public.tasks_lock_user_id()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id and auth.uid() is not null then
    raise exception 'tasks.user_id cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_lock_user_id on public.tasks;
create trigger tasks_lock_user_id
  before update on public.tasks
  for each row execute function public.tasks_lock_user_id();

-- Compatibility: old clients still write to shared_workspaces.
create or replace function public.sync_shared_workspace_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  recipient uuid := coalesce(new.received_by, new.user_id);
begin
  if recipient is not null and exists (
    select 1 from public.workspaces w
    where w.id = new.workspace_id and w.user_id = new.shared_by and w.user_id <> recipient
  ) then
    insert into public.workspace_members (workspace_id, user_id, role)
    values (new.workspace_id, recipient, 'editor')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create or replace function public.sync_shared_workspace_delete()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.workspace_members
  where workspace_id = old.workspace_id
    and user_id = coalesce(old.received_by, old.user_id)
    and role <> 'owner';
  return old;
end;
$$;

create or replace function public.sync_member_delete_to_shared()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.shared_workspaces
  where workspace_id = old.workspace_id
    and (received_by = old.user_id or user_id = old.user_id);
  return old;
end;
$$;

drop trigger if exists sync_shared_workspace_insert on public.shared_workspaces;
create trigger sync_shared_workspace_insert
  after insert on public.shared_workspaces
  for each row execute function public.sync_shared_workspace_insert();

drop trigger if exists sync_shared_workspace_delete on public.shared_workspaces;
create trigger sync_shared_workspace_delete
  after delete on public.shared_workspaces
  for each row execute function public.sync_shared_workspace_delete();

drop trigger if exists sync_member_delete_to_shared on public.workspace_members;
create trigger sync_member_delete_to_shared
  after delete on public.workspace_members
  for each row execute function public.sync_member_delete_to_shared();

-- -----------------------------------------------------------------------------
-- 5. RPCs
-- -----------------------------------------------------------------------------

-- Returns: 'sent' | 'accepted' (they had already asked you) | 'already_sent'
--        | 'already_friends' | 'user_not_found' | 'self'
create or replace function public.send_friend_request(target_username text)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  target uuid;
  reverse_id uuid;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select p.id into target
  from public.profiles p
  where lower(p.username) = lower(trim(target_username))
  limit 1;

  if target is null then return 'user_not_found'; end if;
  if target = me then return 'self'; end if;
  if public.are_friends(me, target) then return 'already_friends'; end if;

  select fr.id into reverse_id
  from public.friend_requests fr
  where fr.from_user_id = target and fr.to_user_id = me and fr.status = 'pending'
  limit 1;

  if reverse_id is not null then
    update public.friend_requests set status = 'accepted' where id = reverse_id;
    perform public.ensure_friendship(me, target);
    return 'accepted';
  end if;

  insert into public.friend_requests (from_user_id, to_user_id, status)
  values (me, target, 'pending')
  on conflict do nothing;

  if not found then return 'already_sent'; end if;
  return 'sent';
end;
$$;

create or replace function public.accept_friend_request(request_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  req public.friend_requests;
begin
  select * into req
  from public.friend_requests
  where id = request_id and to_user_id = auth.uid() and status = 'pending'
  for update;

  if not found then
    raise exception 'request_not_found' using errcode = 'P0002';
  end if;

  update public.friend_requests set status = 'accepted' where id = req.id;
  perform public.ensure_friendship(req.from_user_id, req.to_user_id);
end;
$$;

create or replace function public.reject_friend_request(request_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.friend_requests
  set status = 'rejected'
  where id = request_id and to_user_id = auth.uid() and status = 'pending';

  if not found then
    raise exception 'request_not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- Public preview of an invite link (works logged out, for the join page).
create or replace function public.get_workspace_invite(invite_token text)
returns table (
  workspace_id     uuid,
  workspace_name   text,
  workspace_icon   text,
  inviter_username text,
  inviter_avatar   text,
  member_count     integer,
  is_valid         boolean
)
language sql stable security definer
set search_path = ''
as $$
  select
    w.id,
    w.name,
    w.icon,
    p.username::text,
    p.avatar_url,
    (select count(*)::int from public.workspace_members m where m.workspace_id = w.id),
    (i.revoked_at is null
      and (i.expires_at is null or i.expires_at > now())
      and (i.max_uses is null or i.uses < i.max_uses))
  from public.workspace_invites i
  join public.workspaces w on w.id = i.workspace_id
  left join public.profiles p on p.id = i.created_by
  where i.token = invite_token;
$$;

-- Joins the workspace and befriends whoever created the invite.
create or replace function public.join_workspace_by_token(invite_token text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  inv public.workspace_invites;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into inv
  from public.workspace_invites
  where token = invite_token
  for update;

  if not found
     or inv.revoked_at is not null
     or (inv.expires_at is not null and inv.expires_at <= now())
     or (inv.max_uses is not null and inv.uses >= inv.max_uses) then
    raise exception 'invite_invalid' using errcode = 'P0002';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (inv.workspace_id, me, inv.role)
  on conflict do nothing;

  if found then
    update public.workspace_invites set uses = uses + 1 where id = inv.id;
  end if;

  if inv.created_by is not null and inv.created_by <> me then
    perform public.ensure_friendship(me, inv.created_by);
  end if;

  return inv.workspace_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Function privileges
-- -----------------------------------------------------------------------------

revoke all on function public.my_workspace_ids(text)          from public, anon;
revoke all on function public.are_friends(uuid, uuid)         from public, anon;
revoke all on function public.ensure_friendship(uuid, uuid)   from public, anon, authenticated;
revoke all on function public.handle_new_workspace()          from public, anon, authenticated;
revoke all on function public.sync_shared_workspace_insert()  from public, anon, authenticated;
revoke all on function public.sync_shared_workspace_delete()  from public, anon, authenticated;
revoke all on function public.sync_member_delete_to_shared()  from public, anon, authenticated;
revoke all on function public.send_friend_request(text)       from public, anon;
revoke all on function public.accept_friend_request(uuid)     from public, anon;
revoke all on function public.reject_friend_request(uuid)     from public, anon;
revoke all on function public.join_workspace_by_token(text)   from public, anon;
revoke all on function public.get_workspace_invite(text)      from public;

grant execute on function public.my_workspace_ids(text)        to authenticated;
grant execute on function public.are_friends(uuid, uuid)       to authenticated;
grant execute on function public.send_friend_request(text)     to authenticated;
grant execute on function public.accept_friend_request(uuid)   to authenticated;
grant execute on function public.reject_friend_request(uuid)   to authenticated;
grant execute on function public.join_workspace_by_token(text) to authenticated;
grant execute on function public.get_workspace_invite(text)    to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7. RLS policies
-- -----------------------------------------------------------------------------

-- workspace_members ------------------------------------------------------------
alter table public.workspace_members enable row level security;

create policy "Members can see who is in their workspaces"
  on public.workspace_members for select to authenticated
  using (workspace_id in (select public.my_workspace_ids('viewer')));

create policy "Owners can add friends as members"
  on public.workspace_members for insert to authenticated
  with check (
    role <> 'owner'
    and workspace_id in (select public.my_workspace_ids('owner'))
    and public.are_friends((select auth.uid()), user_id)
  );

create policy "Owners can change member roles"
  on public.workspace_members for update to authenticated
  using (role <> 'owner' and workspace_id in (select public.my_workspace_ids('owner')))
  with check (role <> 'owner');

create policy "Members can leave and owners can remove members"
  on public.workspace_members for delete to authenticated
  using (
    role <> 'owner'
    and (
      user_id = (select auth.uid())
      or workspace_id in (select public.my_workspace_ids('owner'))
    )
  );

-- workspace_invites ------------------------------------------------------------
alter table public.workspace_invites enable row level security;

create policy "Editors can see invites of their workspaces"
  on public.workspace_invites for select to authenticated
  using (workspace_id in (select public.my_workspace_ids('editor')));

create policy "Editors can create invites"
  on public.workspace_invites for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and workspace_id in (select public.my_workspace_ids('editor'))
  );

create policy "Editors can revoke invites"
  on public.workspace_invites for update to authenticated
  using (workspace_id in (select public.my_workspace_ids('editor')))
  with check (workspace_id in (select public.my_workspace_ids('editor')));

create policy "Editors can delete invites"
  on public.workspace_invites for delete to authenticated
  using (workspace_id in (select public.my_workspace_ids('editor')));

-- workspaces -------------------------------------------------------------------
drop policy if exists "Users can view their own workspaces" on public.workspaces;
drop policy if exists "Allow update own workspaces"        on public.workspaces;

create policy "Members can view their workspaces"
  on public.workspaces for select to authenticated
  using (
    user_id = (select auth.uid())
    or id in (select public.my_workspace_ids('viewer'))
  );

create policy "Owners can update their workspaces"
  on public.workspaces for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- tasks: replace the 12 overlapping policies with 4 -----------------------------
drop policy if exists "Allow shared workspace viewers"                         on public.tasks;
drop policy if exists "Permitir a los usuarios actualizar sus propias tareas"  on public.tasks;
drop policy if exists "Permitir a los usuarios eliminar sus propias tareas"    on public.tasks;
drop policy if exists "Permitir a los usuarios insertar sus propias tareas"    on public.tasks;
drop policy if exists "Permitir a los usuarios ver sus propias tareas"         on public.tasks;
drop policy if exists "Users can delete their own tasks"                       on public.tasks;
drop policy if exists "Users can insert their own tasks"                       on public.tasks;
drop policy if exists "Users can manage their tasks"                           on public.tasks;
drop policy if exists "Users can update their own tasks"                       on public.tasks;
drop policy if exists "Users can update their tasks"                           on public.tasks;
drop policy if exists "Users can view their own tasks"                         on public.tasks;
drop policy if exists "Users can view their tasks"                             on public.tasks;

create policy "tasks_select_own_or_member"
  on public.tasks for select to authenticated
  using (
    user_id = (select auth.uid())
    or workspace_id in (select public.my_workspace_ids('viewer'))
  );

create policy "tasks_insert_own_in_editable_workspace"
  on public.tasks for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (workspace_id is null or workspace_id in (select public.my_workspace_ids('editor')))
  );

create policy "tasks_update_own_or_editor"
  on public.tasks for update to authenticated
  using (
    user_id = (select auth.uid())
    or workspace_id in (select public.my_workspace_ids('editor'))
  )
  with check (
    (workspace_id is null and user_id = (select auth.uid()))
    or workspace_id in (select public.my_workspace_ids('editor'))
  );

create policy "tasks_delete_own_or_owner"
  on public.tasks for delete to authenticated
  using (
    user_id = (select auth.uid())
    or workspace_id in (select public.my_workspace_ids('owner'))
  );

-- friends: only created through the RPCs above ----------------------------------
drop policy if exists "Users can create a friendship with themselves" on public.friends;

-- friend_requests: accept/reject only through the RPCs ---------------------------
drop policy if exists "Users can accept or reject requests sent to them" on public.friend_requests;
drop policy if exists "Users can send friend requests as themselves"     on public.friend_requests;

create policy "Users can send friend requests as themselves"
  on public.friend_requests for insert to authenticated
  with check (from_user_id = (select auth.uid()) and to_user_id <> (select auth.uid()));

-- shared_workspaces (legacy): only the real owner may insert ---------------------
drop policy if exists "Users can share a workspace"                 on public.shared_workspaces;
drop policy if exists "Users can share a workspace with a friend"   on public.shared_workspaces;

create policy "Owners can share their workspace (legacy)"
  on public.shared_workspaces for insert to authenticated
  with check (
    shared_by = (select auth.uid())
    and exists (
      select 1 from public.workspaces w
      where w.id = workspace_id and w.user_id = (select auth.uid())
    )
  );

commit;
