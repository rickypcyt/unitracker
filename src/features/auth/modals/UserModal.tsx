import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import ProfileHeader from '@/features/profile/components/ProfileHeader';
import BaseModal from '@/shared/components/modals/BaseModal';
import { useAuth } from '@/features/auth/hooks/useAuth';

interface UserModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Shown to new users until they pick a username (see UserModalGate in App).
 * Editing the profile later happens in the Profile & friends modal.
 */
const UserModal = ({ isOpen, onClose }: UserModalProps) => {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [hasUsername, setHasUsername] = useState(false);

  if (!user?.id) return null;

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title={t('profile.welcomeTitle')}
      maxWidth="max-w-md"
      showCloseButton={hasUsername}
      closeOnEsc={hasUsername}
      closeOnOverlayClick={hasUsername}
    >
      <div className="space-y-4 py-2">
        <p className="text-sm text-(--text-secondary)">{t('profile.welcomeText')}</p>
        <ProfileHeader
          userId={user.id}
          email={user.email ?? null}
          onUsernameChange={username => setHasUsername(Boolean(username))}
        />
        {hasUsername && (
          <button
            type="button"
            onClick={onClose}
            className="w-full px-4 py-2.5 rounded-lg border-ui border-(--accent-primary) bg-transparent text-(--accent-primary) font-semibold hover:bg-(--accent-primary)/10 transition-colors"
          >
            {t('profile.continue')}
          </button>
        )}
      </div>
    </BaseModal>
  );
};

export default UserModal;
