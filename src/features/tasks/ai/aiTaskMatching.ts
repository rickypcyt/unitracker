// Deterministic safety net for the AI task generator: catches duplicates the
// model missed (it decides first; this only turns obvious "create" duplicates
// into "skip"). Shared by the API route and its tests.

/** What /api/ai-tasks returns for each item the user mentioned. */
export type AITaskAction = {
  action: 'create' | 'update' | 'skip';
  existingId: string | null;
  existing: { title: string; subject: string | null; deadline: string | null } | null;
  task: {
    title: string;
    description: string;
    subject: string;
    deadline: string | null;
    difficulty: 'easy' | 'medium' | 'hard';
    /** HH:MM (24h). Optional: suggestions saved before times existed don't have them. */
    startTime?: string | null;
    endTime?: string | null;
  };
  reason: string;
};

export type AIQuota = {
  plan?: 'free' | 'pro';
  day_remaining?: number;
  month_remaining?: number;
};

export type ExistingTaskLite = {
  id: string;
  title: string;
  assignment: string | null;
  deadline: string | null; // YYYY-MM-DD (or ISO; only the date part is used)
  startTime?: string | null; // HH:MM
};

export type ProposedTaskLite = {
  title: string;
  subject: string;
  deadline: string | null;
  startTime?: string | null;
};

const STOPWORDS = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'y', 'e', 'a', 'en', 'para', 'por', 'con', 'un', 'una',
  'the', 'of', 'and', 'for', 'to', 'in', 'on', 'a', 'an',
]);

export function normalizeText(s: string | null | undefined): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function tokens(s: string | null | undefined): Set<string> {
  return new Set(normalizeText(s).split(' ').filter(t => t && !STOPWORDS.has(t)));
}

/** Share of the smaller token set that appears in the other one (0..1). */
export function titleOverlap(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / Math.min(ta.size, tb.size);
}

function sameSubject(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return true; // missing subject should not block a match
  return na === nb || na.includes(nb) || nb.includes(na);
}

/** Task times are stored as wall-clock time labelled UTC ("2026-12-04 10:00:00+00") and read back as is. */
export const toTaskTimestamp = (date: string | null, time: string | null | undefined): string | null =>
  date && time ? `${date.slice(0, 10)} ${time}:00+00` : null;

const datePart = (d: string | null | undefined) => (d ? d.slice(0, 10) : null);

/** Returns the existing task that the proposed one most likely duplicates, if any. */
export function findDuplicate(
  proposed: ProposedTaskLite,
  existing: ExistingTaskLite[],
): ExistingTaskLite | null {
  const pDate = datePart(proposed.deadline);
  let best: { task: ExistingTaskLite; score: number } | null = null;

  for (const task of existing) {
    if (datePart(task.deadline) !== pDate) continue;
    // Same day but at another time: a different session, not a duplicate
    if (proposed.startTime && task.startTime && proposed.startTime !== task.startTime) continue;
    if (!sameSubject(proposed.subject, task.assignment)) continue;
    const score = titleOverlap(proposed.title, task.title);
    const threshold = pDate ? 0.6 : 0.8; // be stricter when there is no date to anchor on
    if (score >= threshold && (!best || score > best.score)) best = { task, score };
  }
  return best?.task ?? null;
}
