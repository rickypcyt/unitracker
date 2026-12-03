import { z } from 'zod';

export const habitSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  name: z.string().min(1, 'Habit name is required'),
  created_at: z.string(),
});

export type Habit = z.infer<typeof habitSchema>;

// Form input for create/edit habit modals (react-hook-form)
export const habitFormSchema = z.object({
  name: z.string().trim().min(1, 'Habit name is required').max(100),
});

export type HabitFormValues = z.infer<typeof habitFormSchema>;
