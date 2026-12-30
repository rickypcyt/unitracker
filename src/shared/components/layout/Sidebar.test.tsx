import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Navbar from './Sidebar';

const mocks = vi.hoisted(() => ({ navigateTo: vi.fn(), openSettings: vi.fn() }));
vi.mock('@/shared/context/NavigationContext', () => ({ useNavigation: () => ({ activePage: 'session', ...mocks }) }));
vi.mock('./NavWorkspaceMenu', () => ({ default: () => null }));
vi.mock('./NavSessionTimer', () => ({ default: () => null }));

describe('Top navbar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('navArrowHintSeen', '1');
  });

  it('renders one horizontal navigation without sidebar or hamburger', () => {
    const { container } = render(<Navbar />);
    const navigation = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(within(navigation).getAllByRole('button')).toHaveLength(5);
    expect(screen.getByRole('button', { name: 'Study' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('button', { name: 'Open menu' })).not.toBeInTheDocument();
    expect(container.querySelector('aside')).toBeNull();
    expect(screen.getByRole('banner')).toBeInTheDocument();
  });

  it('navigates directly and opens settings', () => {
    render(<Navbar />);
    fireEvent.click(screen.getByRole('button', { name: 'Tasks' }));
    expect(mocks.navigateTo).toHaveBeenCalledWith('tasks');
    fireEvent.click(screen.getByRole('button', { name: 'UniTracker home' }));
    expect(mocks.navigateTo).toHaveBeenCalledWith('session');
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(mocks.openSettings).toHaveBeenCalledOnce();
  });

  it('keeps settings outside the main navigation', () => {
    render(<Navbar />);
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).not.toContainElement(screen.getByRole('button', { name: 'Settings' }));
  });

  it('shows the arrow-keys hint until it is dismissed', () => {
    localStorage.removeItem('navArrowHintSeen');
    render(<Navbar />);
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('button', { name: 'Got it' })).not.toBeInTheDocument();
    expect(localStorage.getItem('navArrowHintSeen')).toBe('1');
  });
});
