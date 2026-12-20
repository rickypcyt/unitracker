import BaseModal from '@/shared/components/modals/BaseModal';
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
};

const MAX_TEXT_CHARS = 2000;

const AITaskForm = ({
  onClose,
  onSwitchToManual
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

  return <BaseModal
    isOpen={true}
    onClose={() => {
      if (!aiLoading) onClose();
    }}
    title="AI Task Generator"
    maxWidth="max-w-2xl"
    showCloseButton={!aiLoading}
    closeOnEsc={!aiLoading}
    closeOnOverlayClick={!aiLoading}
  >
      <div className="space-y-4">
        {/* Tab Selector */}
        <div className="w-full flex justify-center items-center select-none mb-4 sm:mb-4 px-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="cursor-pointer font-semibold transition-colors duration-150 text-base sm:text-lg text-(--text-secondary) hover:text-(--accent-primary)" onClick={onSwitchToManual}>
              Manual
            </span>
            <span className="text-(--border-primary) font-bold text-base sm:text-lg mx-2">|</span>
            <span className="cursor-pointer font-semibold transition-colors duration-150 text-base sm:text-lg text-(--accent-primary)">
              Auto (AI)
            </span>
          </div>
        </div>

        <form className="flex flex-col h-full items-stretch justify-start space-y-3 sm:space-y-4" onSubmit={handleAISubmit}>
          <div className="w-full">
            <textarea id="aiPrompt" ref={aiTextareaRef} value={aiPrompt} maxLength={MAX_TEXT_CHARS} onChange={e => {
            setAiPrompt(e.target.value);
            localStorage.setItem('aiPromptDraft', e.target.value);
          }} className="w-full min-h-[150px] sm:min-h-[120px] px-3 py-2 text-sm sm:text-base bg-(--bg-primary) border-ui border-(--border-primary) rounded-lg text-(--text-primary) focus:outline-none" placeholder={'Paste your deadlines, e.g.:\n- Hand in the math exercises on the 4th\n- Biology midterm (chapters 3 and 4) on the 14th\nTasks you already have are detected and not duplicated.'} disabled={aiLoading} />
            <div className="flex justify-between text-xs text-(--text-secondary) mt-1">
              <span>
                {quota?.day_remaining !== undefined && `${quota.day_remaining} AI uses left today · ${quota.month_remaining} this month`}
              </span>
              <span>{aiPrompt.length}/{MAX_TEXT_CHARS}</span>
            </div>
          </div>

          {aiError && <div className="text-red-500 text-xs sm:text-sm text-center">{aiError}</div>}

          <div className="w-full">
            <button type="submit" onClick={aiLoading ? handleCancelAI : handleAISubmit} disabled={false} title={aiLoading ? "Click to cancel" : "Send"} className={`w-full px-4 py-2 border-ui rounded-lg font-medium transition-colors duration-200 text-base sm:text-lg shadow-none ${aiLoading ? 'border-red-500 bg-transparent text-red-500 hover:text-red-600 focus:text-red-600' : 'border-(--accent-primary) bg-transparent text-(--accent-primary) hover:bg-transparent hover:text-(--accent-primary) focus:bg-transparent focus:text-(--accent-primary) disabled:opacity-70'}`}>
              {aiLoading ? 'Cancel' : 'Send'}
            </button>
          </div>
        </form>
      </div>

    </BaseModal>;
};
export default AITaskForm;
