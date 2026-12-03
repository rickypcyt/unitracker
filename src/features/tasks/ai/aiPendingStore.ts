import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AITaskAction } from '@/features/tasks/ai/aiTaskMatching';

// Suggestions the AI already returned (and the user already paid a use for)
// but that haven't been applied or discarded yet. Kept in localStorage so a
// refresh, a crash or closing the tab never throws them away.

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

type AIPendingState = {
  actions: AITaskAction[] | null;
  createdAt: number | null;
  setPending: (actions: AITaskAction[]) => void;
  clear: () => void;
};

export const useAIPendingStore = create<AIPendingState>()(persist((set) => ({
  actions: null,
  createdAt: null,
  setPending: (actions) => set({ actions, createdAt: Date.now() }),
  clear: () => set({ actions: null, createdAt: null }),
}), {
  name: 'aiPendingSuggestions',
  storage: createJSONStorage(() => localStorage),
  onRehydrateStorage: () => (state) => {
    if (state?.createdAt && Date.now() - state.createdAt > MAX_AGE_MS) state.clear();
  },
}));
