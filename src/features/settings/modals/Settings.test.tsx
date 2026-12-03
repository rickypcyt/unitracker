import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsContent } from './Settings';

const mocks = vi.hoisted(() => ({ seen: vi.fn() }));
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ user: null, isLoggedIn: false, loginWithGoogle: vi.fn(), logout: vi.fn() }) }));
vi.mock('@/features/settings/hooks/useTheme', () => ({ default: () => ({ accentPalette: '#0A84FF', setAccentPalette: vi.fn(), themePreference: 'dark', handleThemeChange: vi.fn(), currentTheme: 'dark' }) }));
vi.mock('@/features/settings/hooks/useChangelog', () => ({ useChangelog: () => ({ hasNewChanges: true, markAsSeen: mocks.seen }) }));
vi.mock('@/features/settings/components/TimezoneSelector', () => ({ default: () => <div>Timezone selector</div> }));
vi.mock('@/features/settings/components/DataExportImportPanel', () => ({ default: () => <div>Export and import data</div> }));
vi.mock('@/features/tasks/modals/ManageAssignmentsModal', () => ({ default: () => null }));
vi.mock('@/features/tasks/modals/ManageCompletedTasksModal', () => ({ default: () => null }));
vi.mock('@/features/session/modals/ManageSessionsModal', () => ({ default: () => null }));

describe('Settings mobile navigation', () => {
  beforeEach(() => mocks.seen.mockClear());

  it('shows every section in a horizontally scrollable row on mobile', () => {
    render(<SettingsContent />);
    const sections = screen.getByRole('group', { name: 'Settings sections' });
    expect(sections).toHaveClass('flex', 'overflow-x-auto', 'shrink-0');
    for (const name of ['Look', 'Data', "What's New", 'About']) {
      expect(within(sections).getByRole('button', { name })).toHaveClass('shrink-0', 'sm:flex-1');
    }
  });

  it('selects every section directly and updates the active button', () => {
    render(<SettingsContent />);
    for (const [name, content] of [['Data', 'Export and import data'], ["What's New", 'Added'], ['About', 'The Story'], ['Look', 'Theme']] as const) {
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
    expect(content).not.toContainElement(screen.getByRole('group', { name: 'Settings sections' }));
  });
});
