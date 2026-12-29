import 'react-datepicker/dist/react-datepicker.css';

import { ArrowRight, BookOpen, Calendar, Check, Circle, EyeOff, Pencil, Plus, Sparkles, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import BaseModal from '@/shared/components/modals/BaseModal';
import TimeInput from '@/shared/components/ui/TimeInput';
import { to12Hour } from '@/shared/utils/timeUtils';
import DatePicker from 'react-datepicker';
import { registerLocale } from 'react-datepicker';
import { useDatePickerLocale, withMondayStart } from '@/shared/hooks/useDatePickerLocale';
import { getLocalDateString } from '@/shared/utils/dateUtils';
import type { AITaskAction } from '@/features/tasks/ai/aiTaskMatching';

// Register all supported locales (date-fns v4 named exports)
import { enUS } from 'date-fns/locale/en-US';
import { es } from 'date-fns/locale/es';
import { hi } from 'date-fns/locale/hi';

registerLocale('en', withMondayStart(enUS));
registerLocale('es', withMondayStart(es));
registerLocale('hi', withMondayStart(hi));

type Props = {
  isOpen: boolean;
  actions?: AITaskAction[];
  onApply?: (actions: AITaskAction[]) => void | Promise<void>;
  onCancel: () => void;
};

type Task = AITaskAction['task'];
type Difficulty = Task['difficulty'];

/** One row in the preview: the AI suggestion plus whether the user keeps it. */
type Item = {
  key: number;
  suggestion: AITaskAction;
  task: Task;
  included: boolean;
};

// Same palette as TaskItem
const DIFFICULTY_COLOR: Record<Difficulty, string> = {
  easy: 'text-[#00FF41]',
  medium: 'text-[#00BFFF]',
  hard: 'text-[#FF003C]',
};

const BADGE_CLASS: Record<AITaskAction['action'], string> = {
  create: 'text-green-500 border-green-500/40 bg-green-500/10',
  update: 'text-amber-500 border-amber-500/40 bg-amber-500/10',
  skip: 'text-(--text-secondary) border-(--border-primary) bg-(--bg-primary)',
};

const ORDER: Record<AITaskAction['action'], number> = { create: 0, update: 1, skip: 2 };

function parseDate(d: string | null): Date | null {
  if (!d) return null;
  const date = new Date(`${d}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function useDateLabel() {
  const { i18n, t } = useTranslation();
  return useMemo(() => {
    const lang = i18n.language || 'en';
    const dateFmt = new Intl.DateTimeFormat(lang, { weekday: 'short', day: 'numeric', month: 'short' });
    const relFmt = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
    return (d: string | null): { label: string; relative: string | null; overdue: boolean } => {
      const date = parseDate(d);
      if (!date) return { label: t('common.noDueDate'), relative: null, overdue: false };
      const today = parseDate(getLocalDateString())!;
      const days = Math.round((date.getTime() - today.getTime()) / 86400000);
      return { label: dateFmt.format(date), relative: relFmt.format(days, 'day'), overdue: days < 0 };
    };
  }, [i18n.language, t]);
}

const AIPreviewModal = ({ isOpen, actions = [], onApply, onCancel }: Props) => {
  const { t } = useTranslation();
  const formatDate = useDateLabel();
  const datePickerLocale = useDatePickerLocale();

  const [items, setItems] = useState<Item[]>([]);
  const [editKey, setEditKey] = useState<number | null>(null);
  const [draft, setDraft] = useState<Task | null>(null);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setItems(
        actions
          .map((suggestion, key) => ({ key, suggestion, task: { ...suggestion.task }, included: suggestion.action !== 'skip' }))
          .sort((a, b) => ORDER[a.suggestion.action] - ORDER[b.suggestion.action] || a.key - b.key),
      );
    }
    setEditKey(null);
    setApplying(false);
  }, [actions, isOpen]);

  const toggle = (key: number) =>
    setItems(prev => prev.map(it => it.key === key ? { ...it, included: !it.included } : it));

  const beginEdit = (item: Item) => {
    setEditKey(item.key);
    setDraft({ ...item.task });
  };

  const saveEdit = () => {
    if (editKey === null || !draft) return;
    setItems(prev => prev.map(it => it.key === editKey ? { ...it, task: { ...draft, title: draft.title.trim() || it.task.title } } : it));
    setEditKey(null);
  };

  const selected = items.filter(it => it.included).length;
  const proposals = items.filter(it => it.suggestion.action !== 'skip');
  const existing = items.filter(it => it.suggestion.action === 'skip');

  const handleApply = async () => {
    if (selected === 0 || applying) return;
    setApplying(true);
    try {
      // Unchecked → skip. A checked "already exists" item is created anyway.
      await onApply?.(items.map(({ suggestion, task, included }) => ({
        ...suggestion,
        task,
        action: !included ? 'skip' : suggestion.action === 'skip' ? 'create' : suggestion.action,
      })));
    } finally {
      setApplying(false);
    }
  };

  const inputClass = 'w-full min-w-0 px-2 py-1.5 bg-(--bg-primary) border-ui border-(--border-primary) rounded-lg text-(--text-primary) text-sm focus:outline-none focus:border-(--accent-primary)';
  const labelClass = 'text-xs font-semibold text-(--text-secondary)';

  const renderEditor = () => draft && (
    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2" onClick={(e) => e.stopPropagation()}>
      <label className="sm:col-span-2 space-y-1">
        <span className={labelClass}>{t('aiPreview.fieldTitle')}</span>
        <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className={inputClass} maxLength={100} />
      </label>
      <label className="sm:col-span-2 space-y-1">
        <span className={labelClass}>{t('aiPreview.fieldDescription')}</span>
        <input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className={inputClass} maxLength={500} />
      </label>
      <label className="space-y-1">
        <span className={labelClass}>{t('aiPreview.fieldSubject')}</span>
        <input value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} className={inputClass} maxLength={100} />
      </label>
      <label className="space-y-1">
        <span className={labelClass}>{t('aiPreview.fieldDate')}</span>
        <div className="relative">
          <DatePicker
            selected={parseDate(draft.deadline)}
            onChange={(date) => setDraft({ ...draft, deadline: date ? getLocalDateString(date) : null })}
            className={`${inputClass} pr-8`}
            placeholderText="YYYY-MM-DD"
            dateFormat="yyyy-MM-dd"
            locale={datePickerLocale?.locale}
            popperPlacement="top-start"
            isClearable={false}
          />
          <Calendar size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-(--text-secondary) pointer-events-none" />
        </div>
      </label>
      {draft.deadline && (
        <div className="sm:col-span-2 grid grid-cols-2 gap-2">
          <label className="space-y-1" htmlFor="ai-start-time">
            <span className={labelClass}>{t('aiPreview.fieldStart')}</span>
            <TimeInput
              id="ai-start-time"
              value={draft.startTime ?? ''}
              onChange={(v) => setDraft({ ...draft, startTime: v || null, endTime: v && draft.endTime && draft.endTime > v ? draft.endTime : null })}
              className={inputClass}
            />
          </label>
          <label className="space-y-1" htmlFor="ai-end-time">
            <span className={labelClass}>{t('aiPreview.fieldEnd')}</span>
            <TimeInput
              id="ai-end-time"
              value={draft.endTime ?? ''}
              onChange={(v) => setDraft({ ...draft, endTime: v && draft.startTime && v > draft.startTime ? v : null })}
              className={inputClass}
              disabled={!draft.startTime}
            />
          </label>
        </div>
      )}
      <div className="sm:col-span-2 space-y-1">
        <span className={labelClass}>{t('aiPreview.fieldDifficulty')}</span>
        <div className="flex gap-2">
          {(['easy', 'medium', 'hard'] as const).map(d => (
            <button
              key={d}
              type="button"
              onClick={() => setDraft({ ...draft, difficulty: d })}
              className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border-ui text-sm transition-colors ${draft.difficulty === d ? 'border-(--accent-primary) text-(--text-primary)' : 'border-(--border-primary) text-(--text-secondary)'}`}
            >
              <Circle size={12} strokeWidth={3} className={DIFFICULTY_COLOR[d]} />
              {t(`aiPreview.${d}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="sm:col-span-2 flex justify-end gap-2 mt-1">
        <button type="button" onClick={() => setEditKey(null)} className="px-3 py-1.5 text-sm rounded-lg border-ui border-(--border-primary) text-(--text-secondary) active:scale-95 transition-transform">
          {t('common.cancel')}
        </button>
        <button type="button" onClick={saveEdit} className="px-3 py-1.5 text-sm rounded-lg border-ui border-(--accent-primary) text-(--accent-primary) font-medium active:scale-95 transition-transform">
          {t('common.save')}
        </button>
      </div>
    </div>
  );

  const sectionHeader = (label: string, count: number) => (
    <div className="flex items-center gap-2 px-1 mb-2">
      <span className="text-xs font-semibold uppercase tracking-wide text-(--text-secondary)">{label}</span>
      <span className="text-[11px] font-semibold px-1.5 rounded-md bg-(--bg-secondary) text-(--text-secondary)">{count}</span>
      <div className="flex-1 h-px bg-(--border-primary)" />
    </div>
  );

  const renderProposal = (item: Item) => {
    const { suggestion, task } = item;
    const date = formatDate(task.deadline);
    const before = suggestion.action === 'update' ? suggestion.existing : null;
    const dateChanged = before && before.deadline !== task.deadline;
    const titleChanged = before && before.title !== task.title;
    const isEditing = editKey === item.key;
    const ignored = !item.included;

    return (
      <div
        key={item.key}
        className={`rounded-xl border-ui p-3 sm:p-4 transition-all ${ignored ? 'border-dashed border-(--border-primary) bg-transparent' : 'border-(--border-primary) bg-(--bg-secondary)'}`}
      >
        <div className="flex items-start gap-2">
          <div className={`flex-1 min-w-0 flex items-start gap-2 ${ignored ? 'opacity-50' : ''}`}>
            <Circle size={14} strokeWidth={3} className={`shrink-0 mt-1 ${DIFFICULTY_COLOR[task.difficulty]}`} aria-label={t(`aiPreview.${task.difficulty}`)} />
            <div className={`flex-1 min-w-0 font-semibold text-sm sm:text-base text-(--text-primary) wrap-break-word ${ignored ? 'line-through' : ''}`}>{task.title}</div>
            {suggestion.action === 'update' && (
              <span className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-md border ${BADGE_CLASS.update}`}>{t('aiPreview.badgeUpdate')}</span>
            )}
          </div>
          {!isEditing && !ignored && (
            <button
              type="button"
              title={t('common.edit')}
              aria-label={t('common.edit')}
              onClick={() => beginEdit(item)}
              className="shrink-0 p-1.5 -my-1 rounded-md text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-primary) active:scale-95 transition"
            >
              <Pencil size={14} />
            </button>
          )}
          {!isEditing && (
            <button
              type="button"
              onClick={() => toggle(item.key)}
              className={`shrink-0 -my-1 inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold border transition-colors active:scale-95 ${ignored ? 'border-(--accent-primary)/50 text-(--accent-primary) hover:bg-(--accent-primary)/10' : 'border-(--border-primary) text-(--text-secondary) hover:text-red-500 hover:border-red-500/50'}`}
            >
              {ignored ? <><Undo2 size={12} /> {t('aiPreview.undo')}</> : <><EyeOff size={12} /> {t('aiPreview.ignore')}</>}
            </button>
          )}
        </div>

        {!isEditing && !ignored && (
          <>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-(--text-secondary)">
              {task.subject && (
                <span className="inline-flex items-center gap-1"><BookOpen size={13} /> {task.subject}</span>
              )}
              <span className="inline-flex items-center gap-1">
                <Calendar size={13} />
                {dateChanged && (
                  <>
                    <span className="line-through opacity-70">{formatDate(before!.deadline).label}</span>
                    <ArrowRight size={12} />
                  </>
                )}
                <span className={dateChanged ? 'text-amber-500 font-medium' : ''}>{date.label}</span>
                {task.deadline && task.startTime && (
                  <span>· {to12Hour(task.startTime)}{task.endTime ? ` – ${to12Hour(task.endTime)}` : ''}</span>
                )}
                {date.relative && <span className={`opacity-70 ${date.overdue ? 'text-red-500' : ''}`}>· {date.relative}</span>}
              </span>
            </div>
            {task.description && (
              <div className="mt-1.5 text-xs sm:text-sm text-(--text-secondary) line-clamp-2">{task.description}</div>
            )}
            {titleChanged && (
              <div className="mt-1.5 text-xs text-(--text-secondary)">
                <span className="font-semibold">{t('aiPreview.before')}:</span> <span className="line-through">{before!.title}</span>
              </div>
            )}
            {suggestion.reason && (
              <div className="mt-2 flex items-start gap-1.5 text-xs italic text-(--text-secondary)">
                <Sparkles size={12} className="shrink-0 mt-0.5 text-(--accent-primary)" />
                <span>{suggestion.reason}</span>
              </div>
            )}
          </>
        )}
        {isEditing && renderEditor()}
      </div>
    );
  };

  const renderExisting = (item: Item) => {
    const { task, suggestion } = item;
    const date = formatDate(suggestion.existing?.deadline ?? task.deadline);
    return (
      <div
        key={item.key}
        className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${item.included ? 'bg-(--bg-secondary)' : ''}`}
        title={suggestion.reason}
      >
        <Check size={14} className="shrink-0 text-(--text-secondary) opacity-60" />
        <div className={`flex-1 min-w-0 text-sm truncate ${item.included ? 'text-(--text-primary)' : 'text-(--text-secondary)'}`}>{suggestion.existing?.title ?? task.title}</div>
        <span className="shrink-0 text-xs text-(--text-secondary)">{date.label}</span>
        <button
          type="button"
          onClick={() => toggle(item.key)}
          className={`shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-md border transition-colors active:scale-95 ${item.included ? 'text-green-500 border-green-500/40 bg-green-500/10 hover:bg-green-500/20' : 'border-(--border-primary) text-(--text-secondary) hover:text-(--accent-primary) hover:border-(--accent-primary)/50'}`}
        >
          {item.included
            ? <><Check size={12} strokeWidth={3} /> {t('aiPreview.willAdd')}</>
            : <><Plus size={12} strokeWidth={3} /> {t('aiPreview.addAnyway')}</>}
        </button>
      </div>
    );
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onCancel}
      title={t('aiPreview.title')}
      maxWidth="max-w-lg"
      className="overflow-hidden flex flex-col"
      overlayClassName="bg-white/60! dark:bg-black/70!"
    >
      <div className="flex flex-col h-full max-h-[80vh]">
        <div className="flex-1 overflow-y-auto pb-3 -mx-1 px-1 space-y-5">
          {items.length === 0 && (
            <div className="text-center text-sm text-(--text-secondary) py-8">{t('aiPreview.empty')}</div>
          )}

          {proposals.length > 0 && (
            <section>
              {sectionHeader(t('aiPreview.sectionNew'), proposals.length)}
              <div className="space-y-2 sm:space-y-3">{proposals.map(renderProposal)}</div>
            </section>
          )}

          {existing.length > 0 && (
            <section>
              {sectionHeader(t('aiPreview.alreadyInTasks'), existing.length)}
              <div className="space-y-0.5">{existing.map(renderExisting)}</div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 pt-3 border-t border-(--border-primary) flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-sm font-medium text-(--text-secondary) hover:text-(--text-primary) border-ui border-(--border-primary) active:scale-95 transition-transform"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={selected === 0 || applying}
            className="px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-semibold border-ui border-(--accent-primary) text-(--accent-primary) hover:bg-(--accent-primary)/10 active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Check size={16} />
            {applying ? t('aiPreview.saving') : selected === 0 ? t('aiPreview.nothing') : t('aiPreview.apply', { count: selected })}
          </button>
        </div>
      </div>
    </BaseModal>
  );
};

export default AIPreviewModal;
