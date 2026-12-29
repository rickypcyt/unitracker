import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DayTasksPopover, { computePlacement } from './DayTasksPopover';

const task = { id: 'exam', title: 'Physics exam', completed: false, completed_at: null, deadline: '2026-10-21', assignment: 'Physics' };
const props = { day: new Date(2026, 9, 21), tasks: [task], onClose: vi.fn() };

describe('DayTasksPopover', () => {
  it('shows the day, its tasks and whether they are done', () => {
    render(<DayTasksPopover {...props} tasks={[task, { ...task, id: 'essay', title: 'Essay', completed: true }]} />);
    const popover = screen.getByRole('tooltip', { name: 'Tasks for October 21, 2026' });
    expect(within(popover).getByText('Physics exam')).toBeInTheDocument();
    expect(within(popover).getByText('Essay')).toHaveClass('line-through');
    expect(within(popover).getAllByLabelText('Pending')).toHaveLength(1);
    expect(within(popover).getAllByLabelText('Done')).toHaveLength(1);
  });

  it('is informative only: no actions inside', () => {
    render(<DayTasksPopover {...props} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows an empty state, and nothing without a day', () => {
    const { rerender } = render(<DayTasksPopover {...props} tasks={[]} />);
    expect(screen.getByText('No tasks')).toBeInTheDocument();
    rerender(<DayTasksPopover {...props} day={null} />);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
});

describe('computePlacement', () => {
  const viewport = { width: 1000, height: 800 };
  const cell = (left: number, top: number) => ({ left, top, bottom: top + 30, width: 30 });

  it('centres under the anchor when there is room', () => {
    expect(computePlacement(cell(485, 100), 200, viewport)).toEqual({ top: 138, left: 350, width: 300 });
  });

  it('clamps to the left and right viewport edges', () => {
    expect(computePlacement(cell(0, 100), 200, viewport).left).toBe(8);
    expect(computePlacement(cell(970, 100), 200, viewport).left).toBe(1000 - 300 - 8);
  });

  it('flips above the anchor when it would overflow the bottom', () => {
    const p = computePlacement(cell(485, 700), 200, viewport);
    expect(p.top).toBe(700 - 8 - 200);
  });

  it('shrinks to fit narrow viewports', () => {
    expect(computePlacement(cell(100, 100), 200, { width: 200, height: 800 })).toMatchObject({ left: 8, width: 184 });
  });
});
