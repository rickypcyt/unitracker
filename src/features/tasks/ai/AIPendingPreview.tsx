import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

import AIPreviewModal from '@/features/tasks/ai/AIPreviewModal';
import { addTask, patchTaskAction } from '@/store/TaskActions';
import { useAIPendingStore } from '@/features/tasks/ai/aiPendingStore';
import { toTaskTimestamp, type AITaskAction } from '@/features/tasks/ai/aiTaskMatching';

/** Applies the suggestions and returns the ones that failed. */
async function applyAITaskActions(actions: AITaskAction[]): Promise<AITaskAction[]> {
  const results = await Promise.allSettled(actions.map(a => {
    const fields = {
      title: a.task.title,
      description: a.task.description,
      assignment: a.task.subject || 'General',
      deadline: a.task.deadline,
      difficulty: a.task.difficulty,
    };
    const start_at = toTaskTimestamp(a.task.deadline, a.task.startTime);
    const end_at = start_at ? toTaskTimestamp(a.task.deadline, a.task.endTime) : null;
    if (a.action === 'update' && a.existingId) {
      // No time in the text: keep the one the task already has
      return patchTaskAction(a.existingId, start_at ? { ...fields, start_at, end_at } : fields);
    }
    if (a.action === 'create') {
      return addTask({ ...fields, isRecurring: false, recurrence_weekdays: null, start_at, end_at });
    }
    return Promise.resolve();
  }));
  return actions.filter((_, i) => results[i]!.status === 'rejected');
}

/**
 * App-level preview of AI suggestions. Lives outside the task form so the
 * suggestions survive refreshes and are shown again on any page until the
 * user applies or discards them.
 */
const AIPendingPreview = () => {
  const { t } = useTranslation();
  const actions = useAIPendingStore(s => s.actions);
  const clear = useAIPendingStore(s => s.clear);
  const setPending = useAIPendingStore(s => s.setPending);

  const handleApply = async (final: AITaskAction[]) => {
    const failed = await applyAITaskActions(final);
    if (failed.length > 0) {
      // Keep only what failed so a retry doesn't duplicate what was saved
      // and doesn't spend another AI use
      setPending(failed);
      toast.error(t('aiPreview.applyFailed', { count: failed.length }));
      return;
    }
    clear();
    toast.success(t('aiPreview.applied'));
  };

  return (
    <AIPreviewModal
      isOpen={!!actions && actions.length > 0}
      actions={actions ?? []}
      onApply={handleApply}
      onCancel={clear}
    />
  );
};

export default AIPendingPreview;
