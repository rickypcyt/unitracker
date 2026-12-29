import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TaskItem } from './TaskItem';

const mocks = vi.hoisted(() => ({ update: vi.fn(), edit: vi.fn(), remove: vi.fn(), toggle: vi.fn() }));
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/lib/supabaseClient', () => ({ supabase: {} }));
vi.mock('@/store/appStore', () => ({ useUpdateTaskSuccess: () => mocks.update }));

const task = { id: 'task-1', title: 'Physics exam', completed: false, completed_at: null, status: 'todo' };
const renderTask = (completed = false, activetask = false) => render(<TaskItem task={{ ...task, completed, activetask }} onToggleCompletion={mocks.toggle} onEditTask={mocks.edit} onDelete={mocks.remove} onContextMenu={vi.fn()} />);

describe('TaskItem layout', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows the "Working on it" pill only on active tasks and clears the flag on click', () => {
    const { unmount } = renderTask();
    expect(screen.queryByRole('button', { name: /^Working on this task/ })).not.toBeInTheDocument();
    unmount();
    renderTask(false, true);
    fireEvent.click(screen.getByRole('button', { name: /^Working on this task/ }));
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ id: task.id, status: 'todo', activetask: false }));
  });

  it('keeps completion, edit and delete working', () => {
    renderTask();
    fireEvent.click(screen.getByRole('button', { name: 'Mark as complete' }));
    expect(mocks.toggle).toHaveBeenCalledWith(task.id);
    fireEvent.click(screen.getByRole('button', { name: 'Edit task' }));
    expect(mocks.edit).toHaveBeenCalledWith(expect.objectContaining(task));
    fireEvent.click(screen.getByRole('button', { name: 'Delete task' }));
    expect(mocks.remove).toHaveBeenCalledWith(task.id);
  });

  it('puts the checkbox on the left and keeps edit/delete visible beside the title', () => {
    renderTask();
    const complete = screen.getByRole('button', { name: 'Mark as complete' });
    const edit = screen.getByRole('button', { name: 'Edit task' });
    const del = screen.getByRole('button', { name: 'Delete task' });
    expect(screen.getByRole('listitem').firstElementChild).toBe(complete);
    expect(edit.parentElement).toBe(del.parentElement);
    expect(edit.parentElement).not.toHaveClass('opacity-0');
    expect(complete.compareDocumentPosition(edit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each(['2020-01-01', '2099-01-01'])('shows the deadline with relative time for %s', (date) => {
    render(<TaskItem task={{ ...task, deadline: date }} onToggleCompletion={mocks.toggle} onEditTask={mocks.edit} onContextMenu={vi.fn()} />);
    const relative = screen.getByText(/^· .+/);
    expect(relative.parentElement).toHaveClass('whitespace-nowrap');
  });

  it('hides the pill for completed tasks', () => {
    renderTask(true, true);
    expect(screen.queryByRole('button', { name: /^Working on this task/ })).not.toBeInTheDocument();
  });
});
