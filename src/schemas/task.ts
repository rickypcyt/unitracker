import { z } from 'zod';

export const recurrenceTypeSchema = z.enum(['none', 'weekly']);
export const taskSchema = z.object({
  id: z.string(),
  title: z.string().min(3).max(100),
  description: z.string().max(500).optional(),
  completed: z.boolean(),
  completed_at: z.string().nullable(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
  deadline: z.string().nullable().optional(),
  due_date: z.string().nullable().optional(),
  priority: z.number().optional(),
  tags: z.array(z.string()).optional(),
  user_id: z.string().optional(),
  workspace_id: z.string().nullable().optional(),
  activetask: z.boolean().optional(),
  difficulty: z.string().optional(),
  assignment: z.string().optional(),
  subject_id: z.string().nullable().optional(),
  status: z.string().optional(),
  recurrence_type: recurrenceTypeSchema.nullable().optional(),
  recurrence_weekdays: z.array(z.number().min(0).max(6)).nullable().optional(),
  start_at: z.string().nullable().optional(),
  end_at: z.string().nullable().optional(),
});

export type Task = z.infer<typeof taskSchema>;
