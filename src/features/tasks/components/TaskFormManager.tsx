import AITaskForm from '@/features/tasks/ai/AITaskForm';
import TaskForm from './TaskForm';
import { useState } from 'react';
import { usePersistentState } from '@/shared/hooks/usePersistentState';
type TaskFormManagerProps = {
  initialWorkspaceId?: string | null;
  initialAssignment?: string | null;
  initialTask?: any | null;
  initialDeadline?: string | Date | null;
  initialActiveTab?: 'ai' | 'manual';
  focusOnDate?: boolean;
  onClose: () => void;
  onTaskCreated?: (id: string) => void;
};
const TaskFormManager = ({
  initialWorkspaceId = null,
  initialAssignment = null,
  initialTask = null,
  initialDeadline = null,
  initialActiveTab = 'manual',
  focusOnDate = false,
  onClose,
  onTaskCreated
}: TaskFormManagerProps) => {
  // The Manual/AI tab survives a refresh; editing an existing task is always manual
  const [savedMode, setSavedMode] = usePersistentState<'ai' | 'manual'>('taskForm:mode', initialActiveTab);
  const activeMode = initialTask ? 'manual' : savedMode;
  // After a Manual <-> AI switch the new form opens instantly (no entry animation) so it reads
  // as the same modal changing tab
  const [switched, setSwitched] = useState(false);
  const handleClose = () => {
    setSavedMode(initialActiveTab);
    onClose();
  };
  if (activeMode === 'ai') {
    return <AITaskForm instant={switched} onClose={handleClose} onSwitchToManual={() => { setSwitched(true); setSavedMode('manual'); }} />;
  }
  return <TaskForm initialWorkspaceId={initialWorkspaceId} initialAssignment={initialAssignment} initialTask={initialTask} initialDeadline={initialDeadline} focusOnDate={focusOnDate} instant={switched} onClose={handleClose} onTaskCreated={onTaskCreated || (() => {})} onSwitchToAI={() => {
    setSwitched(true);
    setSavedMode('ai');
  }} />;
};
export default TaskFormManager;