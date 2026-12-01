import { supabase } from '@/utils/supabaseClient';
import type { Workspace, CreateWorkspaceInput } from '@/schemas/workspace';

export class WorkspaceService {
  /**
   * Workspaces the user owns plus the ones they joined (RLS returns both).
   * Compare `workspace.user_id` with the current user to tell them apart.
   */
  static async fetchWorkspaces(_userId: string): Promise<Workspace[]> {
    const { data, error } = await supabase
      .from('workspaces')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) throw error;
    return (data ?? []) as Workspace[];
  }

  static async createWorkspace(input: CreateWorkspaceInput & { user_id: string }): Promise<Workspace> {
    const { data, error } = await supabase
      .from('workspaces')
      .insert([input])
      .select()
      .single();

    if (error) throw error;
    return data as Workspace;
  }

  static async updateWorkspace(id: string, updates: Partial<Workspace>): Promise<Workspace> {
    const { data, error } = await supabase
      .from('workspaces')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data as Workspace;
  }

  static async deleteWorkspace(id: string): Promise<void> {
    const { error } = await supabase.from('workspaces').delete().eq('id', id);
    if (error) throw error;
  }
}

export type WorkspaceRole = 'owner' | 'editor' | 'viewer';

/**
 * A membership seen from the current user's point of view.
 * - direction 'outgoing': someone else is a member of a workspace I own.
 * - direction 'incoming': I am a member of a workspace someone else owns.
 */
export interface SharedWorkspaceEntry {
  workspaceId: string;
  workspaceName: string;
  workspaceIcon: string;
  ownerId: string;
  memberId: string;
  role: WorkspaceRole;
  joinedAt: string;
  direction: 'outgoing' | 'incoming';
}

type MemberRow = {
  workspace_id: string;
  user_id: string;
  role: WorkspaceRole;
  joined_at: string;
  workspace: { id: string; name: string; icon: string | null; user_id: string } | null;
};

export class SharedWorkspaceService {
  static async fetchSharedWorkspaces(userId: string): Promise<SharedWorkspaceEntry[]> {
    // RLS returns every membership row of every workspace I belong to.
    const { data, error } = await supabase
      .from('workspace_members')
      .select('workspace_id, user_id, role, joined_at, workspace:workspaces(id, name, icon, user_id)')
      .neq('role', 'owner');

    if (error) throw error;

    return ((data ?? []) as unknown as MemberRow[]).reduce<SharedWorkspaceEntry[]>((acc, row) => {
      const ws = row.workspace;
      if (!ws) return acc;
      const iOwnIt = ws.user_id === userId;
      const isMe = row.user_id === userId;
      // Skip co-members of a workspace someone else owns: only the owner<->me link matters here.
      if (!iOwnIt && !isMe) return acc;
      acc.push({
        workspaceId: ws.id,
        workspaceName: ws.name,
        workspaceIcon: ws.icon || 'Briefcase',
        ownerId: ws.user_id,
        memberId: row.user_id,
        role: row.role,
        joinedAt: row.joined_at,
        direction: iOwnIt ? 'outgoing' : 'incoming',
      });
      return acc;
    }, []);
  }

  /** Adds a friend to a workspace I own. RLS requires that we are friends. */
  static async shareWorkspace(workspaceId: string, memberId: string, role: Exclude<WorkspaceRole, 'owner'> = 'editor'): Promise<void> {
    const { error } = await supabase
      .from('workspace_members')
      .insert([{ workspace_id: workspaceId, user_id: memberId, role }]);

    if (error) throw error;
  }

  /** Owner removes a member, or a member leaves (memberId = self). */
  static async removeMember(workspaceId: string, memberId: string): Promise<void> {
    const { error } = await supabase
      .from('workspace_members')
      .delete()
      .eq('workspace_id', workspaceId)
      .eq('user_id', memberId);

    if (error) throw error;
  }
}

export interface WorkspaceMember {
  userId: string;
  role: WorkspaceRole;
  joinedAt: string;
  username: string | null;
  avatarUrl: string | null;
}

export interface WorkspaceInvitePreview {
  workspace_id: string;
  workspace_name: string;
  workspace_icon: string | null;
  inviter_username: string | null;
  inviter_avatar: string | null;
  member_count: number;
  is_valid: boolean;
}

const PENDING_INVITE_KEY = 'pendingInviteToken';

export class WorkspaceInviteService {
  static async fetchMembers(workspaceId: string): Promise<WorkspaceMember[]> {
    const { data, error } = await supabase
      .from('workspace_members')
      .select('user_id, role, joined_at')
      .eq('workspace_id', workspaceId)
      .order('joined_at', { ascending: true });

    if (error) throw error;
    const rows = data ?? [];
    if (rows.length === 0) return [];

    // workspace_members.user_id points at auth.users, so profiles can't be embedded.
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, username, avatar_url')
      .in('id', rows.map(row => row.user_id));
    const byId = new Map((profiles ?? []).map(p => [p.id as string, p]));

    return rows.map(row => {
      const profile = byId.get(row.user_id);
      return {
        userId: row.user_id,
        role: row.role as WorkspaceRole,
        joinedAt: row.joined_at,
        username: (profile?.username as string | null) ?? null,
        avatarUrl: (profile?.avatar_url as string | null) ?? null,
      };
    });
  }

  /** Reuses my latest still-valid open link for this workspace, or creates one. */
  static async getOrCreateInviteToken(workspaceId: string, userId: string): Promise<string> {
    const { data: existing } = await supabase
      .from('workspace_invites')
      .select('token')
      .eq('workspace_id', workspaceId)
      .eq('created_by', userId)
      .is('revoked_at', null)
      .is('max_uses', null)
      .gt('expires_at', new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing?.token) return existing.token as string;

    const { data, error } = await supabase
      .from('workspace_invites')
      .insert([{ workspace_id: workspaceId, created_by: userId }])
      .select('token')
      .single();

    if (error) throw error;
    return data.token as string;
  }

  /** Revokes every open link of this workspace (the next copy creates a fresh one). */
  static async resetInviteLinks(workspaceId: string): Promise<void> {
    const { error } = await supabase
      .from('workspace_invites')
      .update({ revoked_at: new Date().toISOString() })
      .eq('workspace_id', workspaceId)
      .is('revoked_at', null);

    if (error) throw error;
  }

  static buildInviteUrl(token: string): string {
    return `${window.location.origin}/join/${token}`;
  }

  static async getInvitePreview(token: string): Promise<WorkspaceInvitePreview | null> {
    const { data, error } = await supabase.rpc('get_workspace_invite', { invite_token: token });
    if (error) throw error;
    const rows = (data ?? []) as WorkspaceInvitePreview[];
    return rows[0] ?? null;
  }

  /** Joins the workspace and returns its id. Also befriends whoever made the link. */
  static async joinByToken(token: string): Promise<string> {
    const { data, error } = await supabase.rpc('join_workspace_by_token', { invite_token: token });
    if (error) throw error;
    return data as string;
  }

  // A logged-out visitor opens a link -> we remember it until they sign in.
  static setPendingInvite(token: string) {
    try { localStorage.setItem(PENDING_INVITE_KEY, token); } catch { /* ignore */ }
  }

  static getPendingInvite(): string | null {
    try { return localStorage.getItem(PENDING_INVITE_KEY); } catch { return null; }
  }

  static clearPendingInvite() {
    try { localStorage.removeItem(PENDING_INVITE_KEY); } catch { /* ignore */ }
  }
}
