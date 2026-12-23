import { Check, Loader2, LogOut, Share2, Trash2, UserPlus, X } from 'lucide-react';
import { FormEvent, useContext, useState } from 'react';
import { SettingsNavContext } from '@/features/settings/settingsNav';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import ProfileHeader from '@/features/profile/components/ProfileHeader';
import { useAuth } from '@/features/auth/hooks/useAuth';
import {
  type FriendProfile,
  type FriendRequestRecord,
  type SendFriendRequestStatus,
  useFriendManagement,
} from '@/features/profile/hooks/useFriendManagement';
import BaseModal from '@/shared/components/modals/BaseModal';
import WorkspaceMembersModal, { MemberAvatar } from '@/features/workspaces/modals/WorkspaceMembersModal';
import { useWorkspace, useWorkspaceActions } from '@/store/appStore';
import type { Workspace } from '@/types/workspace';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const sectionTitle = 'text-xs font-semibold uppercase tracking-wide text-(--text-secondary) mb-2';
const outlineButton = 'flex items-center justify-center gap-1.5 rounded-lg border-ui border-(--accent-primary) bg-transparent text-(--accent-primary) font-semibold hover:bg-(--accent-primary)/10 transition-colors disabled:opacity-50';
const iconButton = 'p-1.5 rounded-md transition-colors disabled:opacity-50';

/**
 * Profile & friends in one place: who you are, who wants to be your friend,
 * who your friends are, and how to add more.
 */
const ProfileModal = ({ isOpen, onClose }: ProfileModalProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const userId = (user?.id as string | undefined) ?? null;
  const {
    friends,
    receivedRequests,
    sentRequests,
    loading,
    handleSendRequest,
    handleAccept,
    handleReject,
    handleCancelRequest,
    handleRemoveFriend,
  } = useFriendManagement(userId);
  const { workspaces, currentWorkspace } = useWorkspace();
  const { setWorkspaces } = useWorkspaceActions();

  const [query, setQuery] = useState('');
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState<{ status: SendFriendRequestStatus; name: string } | null>(null);
  const [busyIds, setBusyIds] = useState<string[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  // Inside Settings, sharing is its own section: go there instead of stacking a modal
  const goToSection = useContext(SettingsNavContext);
  const openShare = () => (goToSection ? goToSection('sharing') : setShareOpen(true));
  const [hasUsername, setHasUsername] = useState(true);

  const withBusy = async (id: string, fn: () => Promise<void>) => {
    setBusyIds(prev => [...prev, id]);
    try {
      await fn();
    } catch {
      toast.error(t('profile.genericError'));
    } finally {
      setBusyIds(prev => prev.filter(x => x !== id));
    }
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const name = query.trim().replace(/^@/, '');
    if (!name || sending) return;
    setSending(true);
    setSendResult(null);
    const status = await handleSendRequest(name);
    setSending(false);
    setSendResult({ status, name });
    if (status === 'sent' || status === 'accepted') setQuery('');
  };

  const sendMessage = (() => {
    if (!sendResult) return null;
    const { status, name } = sendResult;
    const ok = status === 'sent' || status === 'accepted';
    const key = {
      sent: 'profile.requestSent',
      accepted: 'profile.nowFriends',
      already_sent: 'profile.alreadySent',
      already_friends: 'profile.alreadyFriends',
      user_not_found: 'profile.userNotFound',
      self: 'profile.cannotAddSelf',
      error: 'profile.genericError',
    }[status];
    return { ok, text: t(key, { name }) };
  })();

  const handleLogout = async () => {
    try {
      onClose();
      await logout();
    } catch (err) {
      console.error('ProfileModal: logout failed', err);
    }
  };

  const handleRemove = (friend: FriendProfile) => {
    if (!window.confirm(t('profile.removeConfirm', { name: friend.username || '?' }))) return;
    void withBusy(friend.id, () => handleRemoveFriend(friend));
  };

  const requestRow = (req: FriendRequestRecord, kind: 'received' | 'sent') => {
    const profile = kind === 'received' ? req.from_user : req.to_user;
    const name = profile?.username || '?';
    const busy = busyIds.includes(req.id);
    return (
      <li key={req.id} className="flex items-center gap-3 p-2 rounded-lg">
        <MemberAvatar name={name} url={profile?.avatar_url ?? null} />
        <span className="flex-1 min-w-0 truncate text-sm text-(--text-primary)">{name}</span>
        {kind === 'received' ? (
          <>
            <button
              onClick={() => void withBusy(req.id, () => handleAccept(req))}
              disabled={busy}
              className={`${outlineButton} px-2.5 py-1 text-sm`}
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              {t('profile.accept')}
            </button>
            <button
              onClick={() => void withBusy(req.id, () => handleReject(req))}
              disabled={busy}
              className={`${iconButton} text-(--text-secondary) hover:text-red-500 hover:bg-red-500/10`}
              title={t('profile.reject')}
              aria-label={`${t('profile.reject')} ${name}`}
            >
              <X className="w-4 h-4" />
            </button>
          </>
        ) : (
          <button
            onClick={() => void withBusy(req.id, () => handleCancelRequest(req))}
            disabled={busy}
            className={`${iconButton} text-(--text-secondary) hover:text-red-500 hover:bg-red-500/10`}
            title={t('profile.cancelRequest')}
            aria-label={`${t('profile.cancelRequest')} ${name}`}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </li>
    );
  };

  // Signed-out visitors (demo) can't have a profile.
  if (!userId) {
    return (
      <BaseModal isOpen={isOpen} onClose={onClose} title={t('profile.title')} maxWidth="max-w-md" closeFooter>
        <div className="flex flex-col items-center gap-4 px-6 py-8 text-center">
          <p className="text-lg font-semibold text-(--text-primary)">{t('settings.account.notSignedIn')}</p>
          <p className="text-sm text-(--text-secondary)">{t('settings.account.signInToSync')}</p>
          <button
            type="button"
            onClick={() => { onClose(); navigate('/login'); }}
            className={`${outlineButton} w-full px-4 py-2.5`}
          >
            {t('settings.account.logIn')}
          </button>
        </div>
      </BaseModal>
    );
  }

  return (
    <>
      <BaseModal isOpen={isOpen} onClose={onClose} title={t('profile.title')} maxWidth="max-w-md" closeFooter>
        <div className="space-y-6">
          <ProfileHeader
            userId={userId}
            email={user?.email ?? null}
            onUsernameChange={username => setHasUsername(Boolean(username))}
          />

          {/* Add a friend by username */}
          <section className="border-t border-(--border-primary) pt-5">
            <h3 className={sectionTitle}>{t('profile.addFriendTitle')}</h3>
            <form onSubmit={handleSend} className="flex gap-2">
              <input
                value={query}
                onChange={e => { setQuery(e.target.value); setSendResult(null); }}
                placeholder={t('profile.addFriendPlaceholder')}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border-ui border-(--border-primary) bg-(--bg-secondary) text-(--text-primary) placeholder-(--text-secondary) focus:outline-none focus:border-(--accent-primary)"
              />
              <button type="submit" disabled={!query.trim() || sending} className={`${outlineButton} px-4 py-2 whitespace-nowrap`}>
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                {t('profile.send')}
              </button>
            </form>
            {sendMessage && (
              <p className={`mt-2 text-sm ${sendMessage.ok ? 'text-(--accent-primary)' : 'text-red-500'}`}>{sendMessage.text}</p>
            )}
            {!hasUsername && <p className="mt-2 text-xs text-(--text-secondary)">{t('profile.setUsernameFirst')}</p>}
          </section>

          {/* Requests waiting for me: first, so they're never missed */}
          {receivedRequests.length > 0 && (
            <section>
              <h3 className={sectionTitle}>{t('profile.requestsTitle', { count: receivedRequests.length })}</h3>
              <ul className="space-y-1 rounded-lg border-ui border-(--accent-primary)/40 p-1">
                {receivedRequests.map(req => requestRow(req, 'received'))}
              </ul>
            </section>
          )}

          {/* Friends */}
          <section>
            <h3 className={sectionTitle}>{t('profile.friendsTitle', { count: friends.length })}</h3>
            {loading && friends.length === 0 ? (
              <div className="h-12 rounded-lg bg-(--bg-secondary) animate-pulse" />
            ) : friends.length === 0 ? (
              <div className="rounded-lg border-ui border-dashed border-(--border-primary) p-4 text-center">
                <p className="text-sm text-(--text-secondary)">{t('profile.noFriends')}</p>
                <button onClick={openShare} className={`${outlineButton} mx-auto mt-3 px-4 py-2 text-sm`}>
                  <Share2 className="w-4 h-4" />
                  {t('profile.shareWorkspace')}
                </button>
              </div>
            ) : (
              <ul className="space-y-1 max-h-64 overflow-y-auto">
                {friends.map(friend => {
                  const name = friend.username || '?';
                  const busy = busyIds.includes(friend.id);
                  return (
                    <li key={friend.id} className="group flex items-center gap-3 p-2 rounded-lg hover:bg-(--bg-secondary) transition-colors">
                      <MemberAvatar name={name} url={friend.avatar_url ?? null} />
                      <span className="flex-1 min-w-0 truncate text-sm text-(--text-primary)">{name}</span>
                      <button
                        onClick={openShare}
                        className={`${iconButton} text-(--text-secondary) hover:text-(--accent-primary) hover:bg-(--accent-primary)/10`}
                        title={t('profile.inviteToWorkspace')}
                        aria-label={`${t('profile.inviteToWorkspace')}: ${name}`}
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleRemove(friend)}
                        disabled={busy}
                        className={`${iconButton} text-(--text-secondary) hover:text-red-500 hover:bg-red-500/10`}
                        title={t('profile.removeFriend')}
                        aria-label={`${t('profile.removeFriend')}: ${name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Requests I sent that are still pending */}
          {sentRequests.length > 0 && (
            <section>
              <h3 className={sectionTitle}>{t('profile.sentTitle', { count: sentRequests.length })}</h3>
              <ul className="space-y-1">{sentRequests.map(req => requestRow(req, 'sent'))}</ul>
            </section>
          )}

          <div className="border-t border-(--border-primary) pt-4">
            <button
              onClick={() => void handleLogout()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border-ui border-red-500/30 text-sm font-medium text-red-500 hover:bg-red-500/10 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              {t('settings.account.logOut')}
            </button>
          </div>
        </div>
      </BaseModal>

      <WorkspaceMembersModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        workspaces={workspaces}
        initialWorkspaceId={currentWorkspace?.id ?? null}
        currentUserId={userId}
        friends={friends}
        onWorkspaceCreated={(ws: Workspace) => setWorkspaces([...workspaces, ws])}
        onLeftWorkspace={workspaceId => setWorkspaces(workspaces.filter(ws => ws.id !== workspaceId))}
      />
    </>
  );
};

export default ProfileModal;
