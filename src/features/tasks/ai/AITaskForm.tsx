import { Sparkles, Wand2 } from 'lucide-react';
import BaseModal from '@/shared/components/modals/BaseModal';
import { TASK_MODAL_HEIGHT } from '@/features/tasks/components/TaskForm';
import { useAIPendingStore } from '@/features/tasks/ai/aiPendingStore';
import { getLocalDateString } from '@/shared/utils/dateUtils';
import { useState } from 'react';
import { useTaskAI } from '@/features/tasks/ai/useTaskAI';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/lib/supabaseClient';
import type { AIQuota, AITaskAction } from '@/features/tasks/ai/aiTaskMatching';

type AITaskFormProps = {
  onClose: () => void;
  onSwitchToManual?: () => void;
  instant?: boolean;
};

const MAX_TEXT_CHARS = 2000;

const AITaskForm = ({
  onClose,
  onSwitchToManual,
  instant = false
}: AITaskFormProps) => {
  const { i18n } = useTranslation();
  const {
    aiPrompt,
    setAiPrompt,
    aiLoading,
    setAiLoading,
    aiError,
    setAiError,
    aiTextareaRef,
    setAiAbortController,
    aiCancelledRef,
    handleCancelAI
  } = useTaskAI('ai');
  const [quota, setQuota] = useState<AIQuota | null>(null);
  const setPending = useAIPendingStore(s => s.setPending);

  const handleAISubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = aiPrompt.trim();
    if (!text) {
      setAiError('Write what you need to add first');
      return;
    }
    if (text.length > MAX_TEXT_CHARS) {
      setAiError(`Text too long (max ${MAX_TEXT_CHARS} characters)`);
      return;
    }
    setAiError('');
    setAiLoading(true);
    aiCancelledRef.current = false;
    const controller = new AbortController();
    setAiAbortController(controller);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        setAiError('Please sign in to use AI');
        return;
      }

      const response = await fetch('/api/ai-tasks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          text,
          today: getLocalDateString(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          lang: i18n.language || 'en'
        }),
        signal: controller.signal
      });
      if (aiCancelledRef.current) return;

      const data = await response.json().catch(() => ({}));
      if (data.quota) setQuota(data.quota);
      if (!response.ok) {
        setAiError(data.error || 'AI request failed');
        return;
      }

      const actions: AITaskAction[] = Array.isArray(data.actions) ? data.actions : [];
      if (actions.length === 0) {
        setAiError('No tasks found in the text');
        return;
      }
      // Hand the result to the app-level preview, which survives refreshes
      setPending(actions);
      setAiPrompt('');
      localStorage.removeItem('aiPromptDraft');
      onClose();
    } catch (error: any) {
      if (aiCancelledRef.current || error?.name === 'AbortError') return;
      console.error('[AI] Error:', error);
      setAiError('Could not reach the AI. Check your connection.');
    } finally {
      setAiLoading(false);
      setAiAbortController(null);
    }
  };

  // Same modal as the manual form (size, header, footer, fonts): only the body changes
  const sectionClass = "rounded-2xl border border-(--text-primary)/12";
  const captionClass = "mb-2 px-1 text-[15px] font-semibold tracking-tight text-(--text-secondary)";
  return <BaseModal
    isOpen={true}
    onClose={() => {
      if (!aiLoading) onClose();
    }}
    title="AI Task Generator"
    maxWidth="max-w-lg lg:max-w-6xl" className="task-modal"
    height={TASK_MODAL_HEIGHT}
    contentClassName="flex flex-col"
    animate={!instant}
    closeOnEsc={!aiLoading}
    closeOnOverlayClick={!aiLoading}
    footer={<>
        <button type="button" onClick={() => { if (!aiLoading) onClose(); }} disabled={aiLoading} className="rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-(--text-secondary) transition-colors hover:bg-(--text-primary)/8 hover:text-(--text-primary) disabled:opacity-40">
          Cancel
        </button>
        {aiLoading ? <button type="button" onClick={handleCancelAI} className="rounded-full px-5 py-2 text-[17px] font-semibold tracking-tight text-red-500 transition-colors hover:bg-red-500/12">
            Stop
          </button> : <button type="submit" form="ai-task-form" className="rounded-full px-5 py-2 text-[17px] font-semibold tracking-tight text-(--accent-primary) transition-colors hover:bg-(--accent-primary)/12">
            Generate tasks
          </button>}
      </>}
  >
      {/* Manual / AI switch: identical to the one in the manual form */}
      <div className="mb-3 flex justify-center">
        <div className="seg">
          <button type="button" className="seg-item" onClick={onSwitchToManual}>
            <Wand2 size={14} />
            Manual
          </button>
          <span className="seg-item is-active">
            <Sparkles size={14} />
            Auto (AI)
          </span>
        </div>
      </div>

      <form id="ai-task-form" className="flex min-h-0 flex-1 flex-col" onSubmit={handleAISubmit}>
        <label htmlFor="aiPrompt" className={`block ${captionClass}`}>Paste or describe your tasks</label>
        <div className={`${sectionClass} flex min-h-40 sm:min-h-80 lg:min-h-40 flex-1 px-4 py-3`}>
          <textarea id="aiPrompt" ref={aiTextareaRef} value={aiPrompt} maxLength={MAX_TEXT_CHARS} onChange={e => {
          setAiPrompt(e.target.value);
          localStorage.setItem('aiPromptDraft', e.target.value);
        }} className="block min-h-0 w-full flex-1 resize-none border-0 bg-transparent text-[17px] leading-7 tracking-tight text-(--text-primary) placeholder-(--text-secondary)/60 focus:outline-none disabled:opacity-60" placeholder={'Paste your deadlines, e.g.:\n- Hand in the math exercises on the 4th\n- Biology midterm (chapters 3 and 4) on the 14th\nTasks you already have are detected and not duplicated.'} disabled={aiLoading} />
        </div>
        <div className="mt-2 flex justify-between gap-3 px-1 text-[13px] tracking-tight text-(--text-secondary)">
          <span>
            {aiLoading ? 'Generating…' : quota?.day_remaining !== undefined && `${quota.day_remaining} AI uses left today · ${quota.month_remaining} this month`}
          </span>
          <span className="tabular-nums">{aiPrompt.length}/{MAX_TEXT_CHARS}</span>
        </div>
        {aiError && <p className="mt-2 px-1 text-sm text-red-500">{aiError}</p>}
      </form>
    </BaseModal>;
};
export default AITaskForm;
