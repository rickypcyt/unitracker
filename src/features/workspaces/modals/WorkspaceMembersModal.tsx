import { BookOpen, Briefcase, Check, Coffee, FolderOpen, Gamepad2, Heart, Home, Link2, Loader2, LogOut, Music, Plane, Plus, RefreshCw, Share2, ShoppingBag, Smartphone, Star, Target, Trophy, Umbrella, User, UserPlus, Users, Wifi, Workflow, X, Zap } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import BaseModal from '@/shared/components/modals/BaseModal';
import {
  SharedWorkspaceService,
  WorkspaceInviteService,
  WorkspaceService,
  type WorkspaceMember,
} from '@/services/WorkspaceService';
import type { Workspace } from '@/types/workspace';
import { withReferral } from '@/features/auth/referral';
import { trackShare } from '@/lib/usage';

interface FriendLike {
  id: string;
  username?: string | null;
  avatar_url?: string | null;
}

interface SharePanelProps {
  onClose: () => void;
  workspace: Workspace;
  currentUserId: string;
  friends?: FriendLike[];
  /** Called after membership changes (someone added/removed). */
  onMembersChanged?: (workspaceId: string) => void;
  onLeftWorkspace?: (workspaceId: string) => void;
}

interface WorkspaceMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Every workspace the user can see (owned + joined). */
  workspaces: Workspace[];
  /** Preselected workspace; falls back to the first one the user owns. */
  initialWorkspaceId?: string | null;
  currentUserId: string;
  friends?: FriendLike[];
  onMembersChanged?: (workspaceId: string) => void;
  onLeftWorkspace?: (workspaceId: string) => void;
  /** A workspace was created from inside the modal; add it to the app's list. */
  onWorkspaceCreated?: (workspace: Workspace) => void;
}

const workspaceIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  Briefcase, FolderOpen, Home, User, Users, Zap, BookOpen, Coffee, Gamepad2, Heart,
  Music, Plane, ShoppingBag, Smartphone, Star, Target, Trophy, Umbrella, Wifi, Workflow,
};

const FALLBACK_AVATAR = '/assets/apple-touch-icon.png';

export const MemberAvatar = ({ name, url, size = 28, className = '' }: { name: string; url?: string | null; size?: number; className?: string }) =>
  url ? (
    <img
      src={url}
      alt={name}
      width={size}
      height={size}
      className={`rounded-full object-cover bg-(--bg-secondary) ${className}`}
      style={{ width: size, height: size }}
      onError={e => { (e.currentTarget as HTMLImageElement).src = FALLBACK_AVATAR; }}
    />
  ) : (
    <span
      aria-label={name}
      className={`rounded-full bg-(--accent-primary)/20 text-(--accent-primary) font-semibold flex items-center justify-center uppercase ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
    >
      {name.slice(0, 1) || '?'}
    </span>
  );

const SharePanel = ({
  onClose,
  workspace,
  currentUserId,
  friends = [],
  onMembersChanged,
  onLeftWorkspace,
}: SharePanelProps) => {
  const { t } = useTranslation();
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busyIds, setBusyIds] = useState<string[]>([]);

  const myRole = members.find(m => m.userId === currentUserId)?.role
    ?? (workspace.user_id === currentUserId ? 'owner' : undefined);
  const isOwner = myRole === 'owner';
  const canInvite = myRole === 'owner' || myRole === 'editor';
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      setMembers(await WorkspaceInviteService.fetchMembers(workspace.id));
    } catch (err) {
      console.error('WorkspaceMembersModal: error loading members', err);
    } finally {
      setLoading(false);
    }
  }, [workspace.id]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const friendsNotMembers = useMemo(() => {
    const memberIds = new Set(members.map(m => m.userId));
    return friends.filter(f => f?.id && !memberIds.has(f.id));
  }, [friends, members]);

  const withBusy = async (id: string, fn: () => Promise<void>) => {
    setBusyIds(prev => [...prev, id]);
    try {
      await fn();
    } catch (err) {
      console.error('WorkspaceMembersModal:', err);
      toast.error(t('sharing.error'));
    } finally {
      setBusyIds(prev => prev.filter(x => x !== id));
    }
  };

  const getInviteUrl = async () => {
    const token = await WorkspaceInviteService.getOrCreateInviteToken(workspace.id, currentUserId);
    return withReferral(WorkspaceInviteService.buildInviteUrl(token), 'workspace_invite', currentUserId);
  };

  const handleCopyLink = async () => {
    setLinkBusy(true);
    try {
      const url = await getInviteUrl();
      await navigator.clipboard.writeText(url);
      trackShare('workspace_invite', 'copy_link');
      setCopied(true);
      toast.success(t('sharing.copied'));
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.error('WorkspaceMembersModal: error copying link', err);
      toast.error(t('sharing.error'));
    } finally {
      setLinkBusy(false);
    }
  };

  const handleNativeShare = async () => {
    setLinkBusy(true);
    try {
      const url = await getInviteUrl();
      await navigator.share({ title: 'UniTracker', text: t('sharing.shareText', { name: workspace.name }), url });
      trackShare('workspace_invite', 'native');
    } catch (err) {
      // AbortError = the user closed the share sheet; not an error.
      if ((err as DOMException)?.name !== 'AbortError') {
        console.error('WorkspaceMembersModal: error sharing link', err);
        toast.error(t('sharing.error'));
      }
    } finally {
      setLinkBusy(false);
    }
  };

  const handleResetLink = async () => {
    setLinkBusy(true);
    try {
      await WorkspaceInviteService.resetInviteLinks(workspace.id);
      setCopied(false);
      toast.success(t('sharing.resetDone'));
    } catch (err) {
      console.error('WorkspaceMembersModal: error resetting links', err);
      toast.error(t('sharing.error'));
    } finally {
      setLinkBusy(false);
    }
  };

  const handleAddFriend = (friend: FriendLike) =>
    withBusy(friend.id, async () => {
      await SharedWorkspaceService.shareWorkspace(workspace.id, friend.id);
      await loadMembers();
      onMembersChanged?.(workspace.id);
    });

  const handleRemove = (member: WorkspaceMember) =>
    withBusy(member.userId, async () => {
      await SharedWorkspaceService.removeMember(workspace.id, member.userId);
      await loadMembers();
      onMembersChanged?.(workspace.id);
    });

  const handleLeave = () => {
    if (!window.confirm(t('sharing.leaveConfirm', { name: workspace.name }))) return;
    void withBusy(currentUserId, async () => {
      await SharedWorkspaceService.removeMember(workspace.id, currentUserId);
      onLeftWorkspace?.(workspace.id);
      onClose();
    });
  };

  const sectionTitle = 'text-xs font-semibold uppercase tracking-wide text-(--text-secondary) mb-2';

  return (
      <div className="space-y-6">
        {/* Invite link: the main way in */}
        {canInvite && (
          <section>
            <h3 className={sectionTitle}>{t('sharing.inviteLinkTitle')}</h3>
            <p className="text-sm text-(--text-secondary) mb-3">{t('sharing.inviteLinkHelp')}</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleCopyLink}
                disabled={linkBusy}
                className="flex-1 min-w-40 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-ui border-(--accent-primary) bg-transparent text-(--accent-primary) font-semibold hover:bg-(--accent-primary)/10 transition-colors disabled:opacity-60"
              >
                {copied ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
                {copied ? t('sharing.copied') : t('sharing.copyLink')}
              </button>
              {canNativeShare && (
                <button
                  onClick={handleNativeShare}
                  disabled={linkBusy}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-ui border-(--accent-primary) text-(--accent-primary) font-semibold hover:bg-(--accent-primary)/10 transition-colors disabled:opacity-60"
                >
                  <Share2 className="w-4 h-4" />
                  {t('sharing.shareLink')}
                </button>
              )}
            </div>
            {isOwner && (
              <button
                onClick={handleResetLink}
                disabled={linkBusy}
                className="mt-2 flex items-center gap-1.5 text-xs text-(--text-secondary) hover:text-(--text-primary) transition-colors disabled:opacity-60"
              >
                <RefreshCw className="w-3 h-3" />
                {t('sharing.resetLink')}
              </button>
            )}
          </section>
        )}

        {/* Friends who aren't in yet: one click */}
        {isOwner && friendsNotMembers.length > 0 && (
          <section>
            <h3 className={sectionTitle}>{t('sharing.addFriendsTitle')}</h3>
            <ul className="space-y-1.5 max-h-40 overflow-y-auto">
              {friendsNotMembers.map(friend => {
                const name = friend.username || '?';
                return (
                  <li key={friend.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-(--bg-secondary)">
                    <MemberAvatar name={name} url={friend.avatar_url} />
                    <span className="flex-1 min-w-0 truncate text-sm text-(--text-primary)">{name}</span>
                    <button
                      onClick={() => void handleAddFriend(friend)}
                      disabled={busyIds.includes(friend.id)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-md text-sm font-medium text-(--accent-primary) hover:bg-(--accent-primary)/10 transition-colors disabled:opacity-50"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {t('sharing.add')}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Current members */}
        <section>
          <h3 className={sectionTitle}>{t('sharing.members', { count: members.length })}</h3>
          {loading && members.length === 0 ? (
            <div className="h-10 rounded-lg bg-(--bg-secondary) animate-pulse" />
          ) : (
            <ul className="space-y-1.5 max-h-56 overflow-y-auto">
              {members.map(member => {
                const isMe = member.userId === currentUserId;
                const name = member.username || '?';
                return (
                  <li key={member.userId} className="flex items-center gap-3 p-2 rounded-lg">
                    <MemberAvatar name={name} url={member.avatarUrl} />
                    <div className="flex-1 min-w-0">
                      <span className="text-sm text-(--text-primary) truncate">
                        {name}
                        {isMe && <span className="text-(--text-secondary)"> ({t('sharing.you')})</span>}
                      </span>
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-(--bg-secondary) text-(--text-secondary)">
                      {t(`sharing.roles.${member.role}`)}
                    </span>
                    {isOwner && !isMe && member.role !== 'owner' && (
                      <button
                        onClick={() => void handleRemove(member)}
                        disabled={busyIds.includes(member.userId)}
                        className="p-1 rounded text-(--text-secondary) hover:text-red-500 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                        title={t('sharing.remove')}
                        aria-label={`${t('sharing.remove')} ${name}`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {myRole && myRole !== 'owner' && (
          <button
            onClick={handleLeave}
            disabled={busyIds.includes(currentUserId)}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-red-500 hover:bg-red-500/10 transition-colors disabled:opacity-50"
          >
            <LogOut className="w-4 h-4" />
            {t('sharing.leave')}
          </button>
        )}
        {!canInvite && myRole === 'viewer' && (
          <p className="text-xs text-(--text-secondary) text-center">{t('sharing.ownerOnly')}</p>
        )}
      </div>
  );
};

const WorkspaceMembersModal = ({
  isOpen,
  onClose,
  workspaces,
  initialWorkspaceId,
  currentUserId,
  friends = [],
  onMembersChanged,
  onLeftWorkspace,
  onWorkspaceCreated,
}: WorkspaceMembersModalProps) => {
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [savingNew, setSavingNew] = useState(false);
  // Workspaces created here, shown immediately even before the parent list updates.
  const [created, setCreated] = useState<Workspace[]>([]);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Owned first, then joined; "All" is not a real workspace.
  const options = useMemo(() => {
    const seen = new Set<string>();
    const list = [...workspaces, ...created].filter(ws => {
      if (!ws?.id || ws.id === 'all' || ws.isAll || seen.has(ws.id)) return false;
      seen.add(ws.id);
      return true;
    });
    const isMine = (ws: Workspace) => !ws.user_id || ws.user_id === currentUserId;
    return [...list.filter(isMine), ...list.filter(ws => !isMine(ws))];
  }, [workspaces, created, currentUserId]);

  // Pick the starting workspace every time the modal opens.
  useEffect(() => {
    if (!isOpen) return;
    const preferred = options.find(ws => ws.id === initialWorkspaceId)
      ?? options.find(ws => !ws.user_id || ws.user_id === currentUserId)
      ?? options[0]
      ?? null;
    setSelectedId(preferred?.id ?? null);
    setCreating(!preferred);
    setNewName('');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the modal opens
  }, [isOpen]);

  useEffect(() => {
    if (creating) nameInputRef.current?.focus();
  }, [creating]);

  const selected = options.find(ws => ws.id === selectedId) ?? null;

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name || savingNew) return;
    setSavingNew(true);
    try {
      const ws = await WorkspaceService.createWorkspace({ name, icon: 'Users', user_id: currentUserId });
      setCreated(prev => [...prev, ws]);
      onWorkspaceCreated?.(ws);
      setSelectedId(ws.id);
      setCreating(false);
      setNewName('');
    } catch (err) {
      console.error('WorkspaceMembersModal: error creating workspace', err);
      toast.error(t('sharing.error'));
    } finally {
      setSavingNew(false);
    }
  };

  const chipBase = 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-ui text-sm font-medium transition-colors max-w-full';

  return (
    <BaseModal isOpen={isOpen} onClose={onClose} title={t('sharing.modalTitle')} maxWidth="max-w-md" closeFooter>
      <div className="space-y-6">
        {/* 1. Which workspace to share (or create one for it) */}
        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-(--text-secondary) mb-2">
            {t('sharing.pickWorkspace')}
          </h3>
          <div className="flex flex-wrap gap-2">
            {options.map(ws => {
              const Icon = workspaceIcons[ws.icon || 'Briefcase'] || Briefcase;
              const active = !creating && ws.id === selectedId;
              const joined = Boolean(ws.user_id && ws.user_id !== currentUserId);
              return (
                <button
                  key={ws.id}
                  onClick={() => { setSelectedId(ws.id); setCreating(false); }}
                  aria-pressed={active}
                  title={joined ? t('sharing.joinedBadge') : undefined}
                  className={`${chipBase} ${active
                    ? 'border-(--accent-primary) text-(--accent-primary)'
                    : 'border-(--border-primary) text-(--text-secondary) hover:text-(--text-primary) hover:border-(--accent-primary)/50'}`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{ws.name}</span>
                  {joined && <Users className="w-3 h-3 shrink-0 opacity-60" />}
                </button>
              );
            })}
            <button
              onClick={() => setCreating(true)}
              aria-pressed={creating}
              className={`${chipBase} border-dashed ${creating
                ? 'border-(--accent-primary) text-(--accent-primary)'
                : 'border-(--border-primary) text-(--text-secondary) hover:text-(--accent-primary) hover:border-(--accent-primary)'}`}
            >
              <Plus className="w-4 h-4" />
              {t('sharing.newWorkspace')}
            </button>
          </div>

          {creating && (
            <form
              className="mt-3"
              onSubmit={e => { e.preventDefault(); void handleCreate(); }}
            >
              {options.length === 0 && (
                <p className="text-sm text-(--text-secondary) mb-2">{t('sharing.createFirst')}</p>
              )}
              <div className="flex gap-2">
                <input
                  ref={nameInputRef}
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  maxLength={60}
                  placeholder={t('sharing.newWorkspacePlaceholder')}
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg border-ui border-(--border-primary) bg-(--bg-secondary) text-(--text-primary) placeholder-(--text-secondary) focus:outline-none focus:border-(--accent-primary)"
                />
                <button
                  type="submit"
                  disabled={!newName.trim() || savingNew}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg border-ui border-(--accent-primary) bg-transparent text-(--accent-primary) font-semibold hover:bg-(--accent-primary)/10 transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  {savingNew && <Loader2 className="w-4 h-4 animate-spin" />}
                  {t('sharing.createAndShare')}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* 2. Invite people to it */}
        {!creating && selected && (
          <SharePanel
            key={selected.id}
            onClose={onClose}
            workspace={selected}
            currentUserId={currentUserId}
            friends={friends}
            {...(onMembersChanged && { onMembersChanged })}
            onLeftWorkspace={workspaceId => {
              setSelectedId(null);
              onLeftWorkspace?.(workspaceId);
            }}
          />
        )}
      </div>
    </BaseModal>
  );
};

export default WorkspaceMembersModal;

