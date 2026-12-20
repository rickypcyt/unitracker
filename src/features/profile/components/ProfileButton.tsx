import { User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PROFILE_UPDATED_EVENT, type ProfileUpdatedDetail } from '@/features/profile/components/ProfileHeader';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useFriendManagement } from '@/features/profile/hooks/useFriendManagement';
import ProfileModal from '@/features/profile/modals/ProfileModal';
import { supabase } from '@/lib/supabaseClient';

/** Navbar avatar: opens Profile & friends, with a dot when friend requests are waiting. */
const ProfileButton = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const userId = (user?.id as string | undefined) ?? null;
  const { receivedRequests } = useFriendManagement(userId);
  const [open, setOpen] = useState(false);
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

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="relative shrink-0 flex size-(--nav-btn) items-center justify-center rounded-xl bg-(--bg-secondary) text-(--text-secondary) hover:bg-(--bg-primary) hover:text-(--text-primary) transition-colors"
        title={label}
        aria-label={label}
      >
        {userId && profile.avatarUrl && brokenUrl !== profile.avatarUrl ? (
          <img
            src={profile.avatarUrl}
            alt=""
            className="h-8 w-8 rounded-full object-cover border-ui border-(--accent-primary)"
            onError={() => setBrokenUrl(profile.avatarUrl)}
          />
        ) : userId && initial ? (
          <span className="h-8 w-8 rounded-full border-ui border-(--accent-primary) text-(--accent-primary) text-sm font-semibold flex items-center justify-center">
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
      <ProfileModal isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
};

export default ProfileButton;
