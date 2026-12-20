import { Briefcase, Loader2, Users } from 'lucide-react';
import { FC, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { PAGE_PATHS } from '@/shared/context/NavigationContext';
import { MemberAvatar } from '@/features/workspaces/modals/WorkspaceMembersModal';
import { WorkspaceInviteService, type WorkspaceInvitePreview } from '@/services/WorkspaceService';

type State =
  | { kind: 'loading' }
  | { kind: 'invalid' }
  | { kind: 'ready'; invite: WorkspaceInvitePreview };

/**
 * Landing for invite links (/join/:token).
 * Logged out: shows what you're invited to and sends you to sign up, remembering the token.
 * Logged in: one click joins; if you came back from signing up, it joins automatically.
 */
const JoinPage: FC = () => {
  const { token = '' } = useParams<{ token: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isLoggedIn, isAuthLoading } = useAuth();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [joining, setJoining] = useState(false);
  const autoJoinTried = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setState({ kind: 'loading' });
    WorkspaceInviteService.getInvitePreview(token)
      .then(invite => {
        if (cancelled) return;
        setState(invite && invite.is_valid ? { kind: 'ready', invite } : { kind: 'invalid' });
        if (!invite?.is_valid) WorkspaceInviteService.clearPendingInvite();
      })
      .catch(() => {
        if (!cancelled) setState({ kind: 'invalid' });
      });
    return () => { cancelled = true; };
  }, [token]);

  const join = useCallback(async (invite: WorkspaceInvitePreview) => {
    setJoining(true);
    try {
      const workspaceId = await WorkspaceInviteService.joinByToken(token);
      WorkspaceInviteService.clearPendingInvite();
      // The app's workspace loader picks this up on mount and selects it.
      try { localStorage.setItem('activeWorkspaceId', workspaceId); } catch { /* ignore */ }
      toast.success(t('sharing.join.joined', { name: invite.workspace_name }));
      navigate(PAGE_PATHS.tasks, { replace: true });
    } catch (err) {
      console.error('JoinPage: error joining workspace', err);
      WorkspaceInviteService.clearPendingInvite();
      setState({ kind: 'invalid' });
    } finally {
      setJoining(false);
    }
  }, [navigate, t, token]);

  // Back from sign-up with this invite pending -> join without another click.
  useEffect(() => {
    if (state.kind !== 'ready' || !isLoggedIn || autoJoinTried.current) return;
    if (WorkspaceInviteService.getPendingInvite() === token) {
      autoJoinTried.current = true;
      void join(state.invite);
    }
  }, [state, isLoggedIn, token, join]);

  const handleSignIn = () => {
    WorkspaceInviteService.setPendingInvite(token);
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-(--bg-primary) flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border-ui border-(--border-primary) bg-(--bg-secondary) p-6 text-center shadow-xl">
        {state.kind === 'loading' && (
          <div className="flex flex-col items-center gap-3 py-8 text-(--text-secondary)">
            <Loader2 className="w-6 h-6 animate-spin" />
            <p className="text-sm">{t('sharing.join.loading')}</p>
          </div>
        )}

        {state.kind === 'invalid' && (
          <div className="py-4">
            <h1 className="text-lg font-semibold text-(--text-primary) mb-2">{t('sharing.join.invalidTitle')}</h1>
            <p className="text-sm text-(--text-secondary) mb-6">{t('sharing.join.invalidText')}</p>
            <button
              onClick={() => navigate('/', { replace: true })}
              className="w-full px-4 py-2.5 rounded-lg border-ui border-(--border-primary) text-(--text-primary) font-medium hover:border-(--accent-primary) transition-colors"
            >
              {t('sharing.join.goHome')}
            </button>
          </div>
        )}

        {state.kind === 'ready' && (
          <>
            {state.invite.inviter_username && (
              <div className="flex justify-center mb-3">
                <MemberAvatar name={state.invite.inviter_username} url={state.invite.inviter_avatar} size={56} />
              </div>
            )}
            <p className="text-sm text-(--text-secondary)">
              {state.invite.inviter_username
                ? t('sharing.join.invitedBy', { name: state.invite.inviter_username })
                : t('sharing.join.invitedGeneric')}
            </p>
            <h1 className="mt-2 flex items-center justify-center gap-2 text-2xl font-bold text-(--text-primary)">
              <Briefcase className="w-5 h-5 text-(--accent-primary)" />
              {state.invite.workspace_name}
            </h1>
            <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-(--text-secondary)">
              <Users className="w-3.5 h-3.5" />
              {t('sharing.join.memberCount', { count: state.invite.member_count })}
            </p>
            <p className="mt-4 text-sm text-(--text-secondary)">{t('sharing.join.pitch')}</p>

            <div className="mt-6">
              {isAuthLoading ? (
                <div className="h-11 rounded-lg bg-(--bg-primary) animate-pulse" />
              ) : isLoggedIn ? (
                <button
                  onClick={() => void join(state.invite)}
                  disabled={joining}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-ui border-(--accent-primary) bg-transparent text-(--accent-primary) font-semibold hover:bg-(--accent-primary)/10 transition-colors disabled:opacity-60"
                >
                  {joining && <Loader2 className="w-4 h-4 animate-spin" />}
                  {joining ? t('sharing.join.joining') : t('sharing.join.joinButton')}
                </button>
              ) : (
                <button
                  onClick={handleSignIn}
                  className="w-full px-4 py-2.5 rounded-lg border-ui border-(--accent-primary) bg-transparent text-(--accent-primary) font-semibold hover:bg-(--accent-primary)/10 transition-colors"
                >
                  {t('sharing.join.signInToJoin')}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default JoinPage;
