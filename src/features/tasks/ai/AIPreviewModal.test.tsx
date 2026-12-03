import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import AIPreviewModal from './AIPreviewModal';
import type { AITaskAction } from '@/features/tasks/ai/aiTaskMatching';

const task = (title: string, deadline: string | null = '2026-12-04'): AITaskAction['task'] => ({
  title, description: '', subject: 'TW', deadline, difficulty: 'medium',
});

const actions: AITaskAction[] = [
  { action: 'skip', existingId: 'e1', existing: { title: 'Parcial TW HTML', subject: 'TW', deadline: '2026-12-10' }, task: task('Parcial TW HTML', '2026-12-10'), reason: 'exists' },
  { action: 'create', existingId: null, existing: null, task: task('Ejercicios TW'), reason: 'new' },
  { action: 'update', existingId: 'e2', existing: { title: 'Parcial ATW', subject: 'ATW', deadline: '2026-12-12' }, task: task('Parcial ATW – temas 3 y 4', '2026-12-14'), reason: 'date changed' },
];

describe('AIPreviewModal', () => {
  it('applies new and updated tasks by default and skips existing ones', async () => {
    const onApply = vi.fn();
    render(<AIPreviewModal isOpen actions={actions} onApply={onApply} onCancel={() => {}} />);

    expect(screen.getByText('Ejercicios TW')).toBeInTheDocument();
    expect(screen.getByText('Parcial TW HTML')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /apply 2 changes/i }));
    await waitFor(() => expect(onApply).toHaveBeenCalled());

    const byTitle = Object.fromEntries(onApply.mock.calls[0]![0].map((a: AITaskAction) => [a.task.title, a.action]));
    expect(byTitle).toEqual({ 'Ejercicios TW': 'create', 'Parcial ATW – temas 3 y 4': 'update', 'Parcial TW HTML': 'skip' });
  });

  it('ignoring skips a suggestion and adding an existing one creates it anyway', async () => {
    const onApply = vi.fn();
    render(<AIPreviewModal isOpen actions={actions} onApply={onApply} onCancel={() => {}} />);

    // Sorted: create, update. Ignore "Ejercicios TW" and add the existing one anyway
    fireEvent.click(screen.getAllByRole('button', { name: /ignore/i })[0]!);
    fireEvent.click(screen.getByRole('button', { name: /^add$/i }));

    fireEvent.click(screen.getByRole('button', { name: /apply 2 changes/i }));
    await waitFor(() => expect(onApply).toHaveBeenCalled());

    const byTitle = Object.fromEntries(onApply.mock.calls[0]![0].map((a: AITaskAction) => [a.task.title, a.action]));
    expect(byTitle).toEqual({ 'Ejercicios TW': 'skip', 'Parcial ATW – temas 3 y 4': 'update', 'Parcial TW HTML': 'create' });
  });

  it('undo brings an ignored suggestion back', async () => {
    const onApply = vi.fn();
    render(<AIPreviewModal isOpen actions={[actions[1]!]} onApply={onApply} onCancel={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /ignore/i }));
    expect(screen.getByRole('button', { name: /nothing to apply/i })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /undo/i }));
    fireEvent.click(screen.getByRole('button', { name: /apply 1 change/i }));
    await waitFor(() => expect(onApply.mock.calls[0]![0][0].action).toBe('create'));
  });

  it('disables apply when nothing is selected', () => {
    render(<AIPreviewModal isOpen actions={[actions[0]!]} onApply={() => {}} onCancel={() => {}} />);
    expect(screen.getByRole('button', { name: /nothing to apply/i })).toBeDisabled();
  });
});
