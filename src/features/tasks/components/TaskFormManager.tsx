import AITaskForm from '@/features/tasks/ai/AITaskForm';
import TaskForm from './TaskForm';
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
  const handleClose = () => {
    setSavedMode(initialActiveTab);
    onClose();
  };
  if (activeMode === 'ai') {
    return <AITaskForm onClose={handleClose} onSwitchToManual={() => setSavedMode('manual')} />;
  }
  return <TaskForm initialWorkspaceId={initialWorkspaceId} initialAssignment={initialAssignment} initialTask={initialTask} initialDeadline={initialDeadline} focusOnDate={focusOnDate} onClose={handleClose} onTaskCreated={onTaskCreated || (() => {})} onSwitchToAI={() => {
    setSavedMode('ai');
  }} />;
};
export default TaskFormManager;