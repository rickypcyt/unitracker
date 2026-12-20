import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { supabase } from '@/lib/supabaseClient';

/**
 * Per-subject colors chosen by the user, keyed by assignment name (tasks.assignment).
 *
 * Kept in localStorage so it works instantly (and signed out), and mirrored to
 * profiles.subject_colors (jsonb) so every device shows the same colors. That column is
 * optional: if it doesn't exist yet the colors just stay local.
 *   supabase/migrations/20261220_profiles_subject_colors.sql
 */

export const SUBJECT_COLOR_PALETTE = [
  '#ef4444', // red
  '#f97316', // orange
  '#f59e0b', // amber
  '#84cc16', // lime
  '#22c55e', // green
  '#14b8a6', // teal
  '#06b6d4', // cyan
  '#3b82f6', // blue
  '#6366f1', // indigo
  '#a855f7', // purple
  '#ec4899', // pink
  '#78716c', // stone
] as const;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

type SubjectColors = Record<string, string>;

interface SubjectColorState {
  colors: SubjectColors;
  /** Signed-in user the colors are mirrored for (null: local only) */
  userId: string | null;
  setColor: (subject: string, color: string | null) => void;
  /** Carries the color over to the new name (copied: the old name may live on in another workspace) */
  renameSubject: (oldName: string, newName: string) => void;
}

const sanitize = (value: unknown): SubjectColors => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result: SubjectColors = {};
  for (const [subject, color] of Object.entries(value as Record<string, unknown>)) {
    if (typeof color === 'string' && HEX_COLOR.test(color)) result[subject] = color.toLowerCase();
  }
  return result;
};

const writeRemote = async (userId: string, colors: SubjectColors) => {
  const { error } = await supabase.from('profiles').update({ subject_colors: colors }).eq('id', userId);
  if (error) console.warn('Subject colors not synced (is profiles.subject_colors missing?):', error.message);
};

// Debounced: dragging in the native color picker changes the color many times a second
let pushTimer: ReturnType<typeof setTimeout> | undefined;
const pushRemote = (userId: string | null, colors: SubjectColors) => {
  if (!userId) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void writeRemote(userId, colors), 600);
};

export const useSubjectColorStore = create<SubjectColorState>()(
  persist(
    (set, get) => {
      const update = (next: SubjectColors) => {
        set({ colors: next });
        pushRemote(get().userId, next);
      };
      return {
        colors: {},
        userId: null,
        setColor: (subject, color) => {
          const key = subject.trim();
          if (!key) return;
          const next = { ...get().colors };
          if (color && HEX_COLOR.test(color)) next[key] = color.toLowerCase();
          else delete next[key];
          update(next);
        },
        renameSubject: (oldName, newName) => {
          const colors = get().colors;
          const color = colors[oldName.trim()];
          const key = newName.trim();
          if (!color || !key || colors[key]) return;
          update({ ...colors, [key]: color });
        },
      };
    },
    {
      name: 'subjectColors',
      partialize: state => ({ colors: state.colors }),
    },
  ),
);

/** The color the user picked for a subject, or undefined (use the app accent) */
export const useSubjectColor = (subject: string | null | undefined): string | undefined =>
  useSubjectColorStore(state => (subject ? state.colors[subject.trim()] : undefined));

/** Translucent background for a chip in the subject's color (#rrggbb + alpha) */
export const subjectTint = (color: string, alpha = 0.15): string =>
  `${color}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`;

/**
 * Loads the signed-in user's colors from their profile. The profile wins; if it has none yet,
 * the colors picked on this device are uploaded so they carry over.
 */
export const useSubjectColorSync = (userId: string | null | undefined): void => {
  useEffect(() => {
    const id = userId ?? null;
    useSubjectColorStore.setState({ userId: id });
    if (!id) return;

    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('subject_colors')
        .eq('id', id)
        .maybeSingle();
      if (cancelled || error) return;
      const remote = data?.subject_colors;
      if (remote && typeof remote === 'object') {
        useSubjectColorStore.setState({ colors: sanitize(remote) });
      } else {
        const local = useSubjectColorStore.getState().colors;
        if (Object.keys(local).length > 0) pushRemote(id, local);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);
};
