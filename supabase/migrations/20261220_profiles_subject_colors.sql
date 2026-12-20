-- Per-subject colors (src/features/tasks/subjectColors.ts)
--
-- Map of assignment name -> hex color the user picked, e.g. { "Calculus": "#3b82f6" }.
-- The app keeps a local copy too; until this column exists the colors just don't sync
-- between devices. Writes use the existing "users update their own profile" policy.

alter table public.profiles
  add column if not exists subject_colors jsonb;
