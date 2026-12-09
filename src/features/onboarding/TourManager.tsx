import React, { ReactNode, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

import AccentColorModal from '@/features/settings/modals/AccentColorModal';
import FirstActionPrompt from '@/features/onboarding/FirstActionPrompt';
import ThemeManager from '@/features/settings/components/ThemeManager';
import useTheme from '@/features/settings/hooks/useTheme';
import { IS_EMBED_DEMO } from '@/features/demo/embed';

interface TourManagerProps {
  children: ReactNode;
}

const TourManager: React.FC<TourManagerProps> = ({ children }) => {
  const { 
    showWelcomeModal, 
    showAccentColorModal, 
    showLoginModal,
    showTour,
    handleTourComplete,
    handleCloseWelcome,
    handleCloseAccentColor,
    handleCloseLogin,
    handleAccentColorSelection,
  } = useTheme();
  const navigate = useNavigate();

  // The welcome modal was removed: skip straight to the next onboarding step
  useEffect(() => {
    if (showWelcomeModal) handleCloseWelcome();
  }, [showWelcomeModal]);

  // The "Unlock Your Full Potential" modal was replaced by the /login page
  useEffect(() => {
    if (!showLoginModal) return;
    handleCloseLogin();
    navigate('/login');
  }, [showLoginModal]);

  // The product tour was removed. Mark it as done right away: FirstActionPrompt waits for
  // the "hasSeenTour" flag, and re-checks on "tourFinished" in case its first check ran
  // while the accent-colour step was still open.
  useEffect(() => {
    if (!showTour) return;
    handleTourComplete();
    window.dispatchEvent(new CustomEvent('tourFinished', { detail: { createdTask: false } }));
  }, [showTour]);

  return (
    <>
      <ThemeManager />
      {children}
      {/* The landing-page demo skips onboarding: visitors land straight on the sample data */}
      {showAccentColorModal && !IS_EMBED_DEMO && (
        <AccentColorModal 
          onClose={handleCloseAccentColor}
          onAccentColorSelect={handleAccentColorSelection}
        />
      )}
      <FirstActionPrompt />
    </>
  );
};

export default TourManager; 