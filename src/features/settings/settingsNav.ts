import { createContext } from 'react';

/**
 * Provided by Settings: jump to another section (e.g. Profile's "Share" button goes to the
 * Sharing section instead of opening a modal on top of Settings). null outside Settings.
 */
export const SettingsNavContext = createContext<((section: string) => void) | null>(null);
