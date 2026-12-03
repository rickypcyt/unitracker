import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DayTasksPopover, { computePlacement } from './DayTasksPopover';

const mocks = vi.hoisted(() => ({
  updateTask: vi.fn(), deleteTask: vi.fn(), save: vi.fn(), remove: vi.fn(), fetch: vi.fn(),
  isLoggedIn: true,
}));
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ isLoggedIn: mocks.isLoggedIn }) }));
vi.mock('@/store/appStore', () => ({
  useAppStore: { getState: () => ({ updateTask: mocks.updateTask, deleteTask: mocks.deleteTask }) },
  useFetchTasks: () => mocks.fetch,
}));
vi.mock('@/services/TaskService', () => ({ TaskService: { updateTask: mocks.save, deleteTask: mocks.remove } }));
vi.mock('@vercel/analytics', () => ({ track: vi.fn() }));
vi.mock('@/features/tasks/components/TaskFormManager', () => ({ default: ({ initialDeadline }: { initialDeadline: string }) => <div role="dialog">Editor {initialDeadline}</div> }));
vi.mock('@/features/tasks/modals/DeleteTasksPop', () => ({ default: ({ onConfirm }: { onConfirm: () => void }) => <button onClick={onConfirm}>Confirm deletion</button> }));
vi.mock('@/features/auth/modals/LoginPromptModal', () => ({ default: () => <div>Login required</div> }));

const task = { id: 'exam', title: 'Physics exam', completed: false, completed_at: null, deadline: '2026-10-21', description: 'Chapter 3' };
const props = { day: new Date(2026, 9, 21), tasks: [task], onClose: vi.fn() };

describe('DayTasksPopover', () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.isLoggedIn = true; mocks.save.mockResolvedValue({ ...task, completed: true }); });

  it('shows details and completes a task through the existing service', async () => {
    render(<DayTasksPopover {...props} />);
    expect(screen.getByText('Chapter 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Complete Physics exam' }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith('exam', expect.objectContaining({ completed: true, status: 'completed' })));
    expect(mocks.updateTask).toHaveBeenCalled();
  });

  it('opens the reused editor with the selected day', () => {
    render(<DayTasksPopover {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add task for this day' }));
    expect(screen.getByText('Editor 2026-10-21')).toBeInTheDocument();
  });

  it('requires confirmation before deleting', async () => {
    render(<DayTasksPopover {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Physics exam' }));
    expect(mocks.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm deletion' }));
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith('exam'));
  });

  it('blocks mutations for demo users', () => {
    mocks.isLoggedIn = false;
    render(<DayTasksPopover {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Complete Physics exam' }));
    expect(screen.getByText('Login required')).toBeInTheDocument();
    expect(mocks.save).not.toHaveBeenCalled();
  });
});

describe('computePlacement', () => {
  const viewport = { width: 1000, height: 800 };
  const cell = (left: number, top: number) => ({ left, top, bottom: top + 30, width: 30 });

  it('centres under the anchor when there is room', () => {
    expect(computePlacement(cell(485, 100), 200, viewport)).toEqual({ top: 138, left: 370, width: 260 });
  });

  it('clamps to the left and right viewport edges', () => {
    expect(computePlacement(cell(0, 100), 200, viewport).left).toBe(8);
    expect(computePlacement(cell(970, 100), 200, viewport).left).toBe(1000 - 260 - 8);
  });

  it('flips above the anchor when it would overflow the bottom', () => {
    const p = computePlacement(cell(485, 700), 200, viewport);
    expect(p.top).toBe(700 - 8 - 200);
  });

  it('shrinks to fit narrow viewports', () => {
    expect(computePlacement(cell(100, 100), 200, { width: 200, height: 800 })).toMatchObject({ left: 8, width: 184 });
  });
});
