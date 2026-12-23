import { ChevronRight, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PROFILE_UPDATED_EVENT, type ProfileUpdatedDetail } from '@/features/profile/components/ProfileHeader';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useFriendManagement } from '@/features/profile/hooks/useFriendManagement';
import { useNavigation } from '@/shared/context/NavigationContext';
import { supabase } from '@/lib/supabaseClient';

/**
 * Opens the Profile & friends section of Settings, with a dot when friend requests are waiting.
 * `nav`: square avatar button. `row`: full-width row (avatar, name, email) used at the top of Settings.
 */
const ProfileButton = ({ variant = 'nav' }: { variant?: 'nav' | 'row' }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const userId = (user?.id as string | undefined) ?? null;
  const { receivedRequests } = useFriendManagement(userId);
  const { openSettings } = useNavigation();
  const open = () => openSettings('profile');
  const [profile, setProfile] = useState<{ avatarUrl: string | null; username: string }>({ avatarUrl: null, username: '' });
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      setProfile({ avatarUrl: null, username: '' });
      return;
    }
    let cancelled = false;
    void supabase
      .from('profiles')
      .select('avatar_url, username')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        setProfile({
          avatarUrl: (data?.avatar_url as string | null) ?? null,
          username: (data?.username as string | null) ?? '',
        });
      });
    return () => { cancelled = true; };
  }, [userId]);

  // Avatar/username edited in the profile modal -> reflect it here right away.
  useEffect(() => {
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<ProfileUpdatedDetail>).detail;
      setProfile(prev => ({
        avatarUrl: detail.avatarUrl !== undefined ? detail.avatarUrl : prev.avatarUrl,
        username: detail.username !== undefined ? detail.username : prev.username,
      }));
    };
    window.addEventListener(PROFILE_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(PROFILE_UPDATED_EVENT, onUpdated);
  }, []);

  const pending = receivedRequests.length;
  const label = pending > 0
    ? `${t('profile.title')} · ${t('profile.requestsTitle', { count: pending })}`
    : t('profile.title');
  const initial = (profile.username || (user?.email as string | undefined) || '').slice(0, 1).toUpperCase();

  if (variant === 'row') {
    const avatar = userId && profile.avatarUrl && brokenUrl !== profile.avatarUrl ? (
      <img
        src={profile.avatarUrl}
        alt=""
        className="h-11 w-11 rounded-full object-cover"
        onError={() => setBrokenUrl(profile.avatarUrl)}
      />
    ) : (
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-(--accent-primary)/15 text-base font-semibold text-(--accent-primary)">
        {userId && initial ? initial : <User size={20} />}
      </span>
    );
    return (
      <>
        <button
          onClick={open}
          className="flex w-full items-center gap-3 rounded-2xl bg-(--text-primary)/6 px-3 py-2.5 text-left transition-colors hover:bg-(--text-primary)/10"
          aria-label={label}
        >
          <span className="relative shrink-0">
            {avatar}
            {pending > 0 && (
              <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-(--accent-primary) ring-2 ring-(--bg-primary)" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold text-(--text-primary)">
              {profile.username || t('profile.title')}
            </span>
            <span className="block truncate text-[13px] text-(--text-secondary)">
              {pending > 0 ? t('profile.requestsTitle', { count: pending }) : ((user?.email as string | undefined) ?? t('profile.title'))}
            </span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-(--text-secondary)" />
        </button>
      </>
    );
  }

  return (
    <>
      <button
        onClick={open}
        className="relative shrink-0 flex size-(--nav-btn) items-center justify-center rounded-xl bg-(--bg-secondary) text-(--text-secondary) hover:bg-(--bg-primary) hover:text-(--text-primary) transition-colors"
        title={label}
        aria-label={label}
      >
        {userId && profile.avatarUrl && brokenUrl !== profile.avatarUrl ? (
          <img
            src={profile.avatarUrl}
            alt=""
            className="h-8 w-8 rounded-full object-cover border-2 border-(--accent-primary)"
            onError={() => setBrokenUrl(profile.avatarUrl)}
          />
        ) : userId && initial ? (
          <span className="h-8 w-8 rounded-full border-2 border-(--accent-primary) text-(--accent-primary) text-sm font-semibold flex items-center justify-center">
            {initial}
          </span>
        ) : (
          <User size={20} />
        )}
        {pending > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-(--accent-primary) ring-2 ring-(--bg-secondary)"
          />
        )}
      </button>
    </>
  );
};

export default ProfileButton;
