import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsContent } from './Settings';

const mocks = vi.hoisted(() => ({ seen: vi.fn() }));
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ user: null, isLoggedIn: false, loginWithGoogle: vi.fn(), logout: vi.fn() }) }));
const settingsRequest = vi.hoisted(() => ({ section: null, nonce: 0 }));
vi.mock('@/shared/context/NavigationContext', () => ({ useNavigation: () => ({ settingsRequest }) }));
vi.mock('@/features/profile/components/ProfileButton', () => ({ default: () => null }));
vi.mock('@/features/settings/hooks/useTheme', () => ({ default: () => ({ accentPalette: '#0A84FF', setAccentPalette: vi.fn(), themePreference: 'dark', handleThemeChange: vi.fn(), currentTheme: 'dark' }) }));
vi.mock('@/features/settings/hooks/useChangelog', () => ({ useChangelog: () => ({ hasNewChanges: true, markAsSeen: mocks.seen }) }));
vi.mock('@/features/settings/components/TimezoneSelector', () => ({ default: () => <div>Timezone selector</div> }));
vi.mock('@/features/settings/components/DataExportImportPanel', () => ({ default: () => <div>Export and import data</div> }));
vi.mock('@/features/tasks/modals/ManageAssignmentsModal', () => ({ default: () => null }));
vi.mock('@/features/tasks/modals/ManageCompletedTasksModal', () => ({ default: () => null }));
vi.mock('@/features/session/modals/ManageSessionsModal', () => ({ default: () => null }));

const SECTIONS = ['Appearance', 'Profile & friends', 'Workspaces', 'Sharing', 'Assignments', 'Sessions', 'Completed tasks', 'Data', "What's new", 'About'];

describe('Settings navigation', () => {
  beforeEach(() => mocks.seen.mockClear());

  it('lists every section in the side panel', () => {
    render(<SettingsContent />);
    const sections = screen.getByRole('navigation', { name: 'Settings sections' });
    for (const name of SECTIONS) {
      expect(within(sections).getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('selects every section directly and updates the active button', () => {
    render(<SettingsContent />);
    for (const [name, content] of [['Data', 'Export and import data'], ["What's new", 'Added'], ['About', 'The Story'], ['Appearance', 'Theme']] as const) {
      const button = screen.getByRole('button', { name });
      fireEvent.click(button);
      expect(button).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getAllByText(content).length).toBeGreaterThan(0);
    }
    expect(mocks.seen).toHaveBeenCalled();
  });

  it('uses vertical scrolling for content while keeping section navigation outside it', () => {
    render(<SettingsContent />);
    const content = screen.getByText('Timezone selector').closest('.overflow-y-auto');
    expect(content).toHaveClass('min-h-0', 'min-w-0', 'overflow-x-hidden', 'p-4', 'sm:p-6');
    expect(content).not.toContainElement(screen.getByRole('navigation', { name: 'Settings sections' }));
  });
});
