// Demo data for unauthenticated users — built via i18n so it follows the active language

import i18n from '@/i18n';
import { getLocalDateString } from '@/shared/utils/dateUtils';
import type { Lap } from '@/schemas/lap';

// Utilidades para fechas relativas
const today = new Date();
const format = (d: Date) => getLocalDateString(d);
const addDays = (date: Date, days: number) => {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
};
const todayStr = format(today);
const yesterdayStr = format(addDays(today, -1));

const t = (key: string) => i18n.t(`demo.${key}`);
const suffix = () => ` ${t('suffix')}`;

export const getDemoWorkspaces = () => [
  { id: 'demo-ws-1', name: `${t('workspaces.university')}${suffix()}` },
  { id: 'demo-ws-2', name: `${t('workspaces.work')}${suffix()}` },
];

// `key` is the i18n key under demo.assignments
const DEMO_ASSIGNMENTS = [
  { id: 'demo-assignment-a', key: 'advMath', workspace_id: 'demo-ws-1' },
  { id: 'demo-assignment-b', key: 'webProject', workspace_id: 'demo-ws-2' },
  { id: 'demo-assignment-c', key: 'physics', workspace_id: 'demo-ws-1' },
  { id: 'demo-assignment-d', key: 'marketing', workspace_id: 'demo-ws-2' },
  { id: 'demo-assignment-e', key: 'history', workspace_id: 'demo-ws-1' },
  { id: 'demo-assignment-f', key: 'mobileApp', workspace_id: 'demo-ws-2' },
  { id: 'demo-assignment-g', key: 'chemistry', workspace_id: 'demo-ws-1' },
  { id: 'demo-assignment-h', key: 'uxDesign', workspace_id: 'demo-ws-2' },
] as const;

type DemoAssignmentKey = (typeof DEMO_ASSIGNMENTS)[number]['key'];

export const getDemoAssignments = () =>
  DEMO_ASSIGNMENTS.map(({ id, key, workspace_id }) => ({
    id,
    name: `${t(`assignments.${key}`)}${suffix()}`,
    workspace_id,
  }));

// The app shows and groups tasks by their `assignment` text, so it must be the name, not the id
export const getDemoAssignmentName = (workspaceId: string) => {
  const match = DEMO_ASSIGNMENTS.find((a) => a.workspace_id === workspaceId) ?? DEMO_ASSIGNMENTS[0];
  return t(`assignments.${match.key}`);
};

// [task key, assignment, due in N days, difficulty, completed N days ago (null = pending)]
const DEMO_TASKS: Array<[string, DemoAssignmentKey, number, 'easy' | 'medium' | 'hard', number | null]> = [
  // University
  ['calculus', 'advMath', 0, 'medium', null],
  ['theorems', 'advMath', -1, 'easy', 1],
  ['mathQuiz', 'advMath', 2, 'medium', null],
  ['linearAlgebra', 'advMath', 4, 'hard', null],
  ['labReport', 'physics', 1, 'medium', null],
  ['opticsReading', 'physics', -2, 'easy', 2],
  ['timeline', 'history', -1, 'easy', null],
  ['essay', 'history', 6, 'hard', null],
  ['titration', 'chemistry', 0, 'medium', null],
  ['periodicTable', 'chemistry', 3, 'easy', null],
  // Work
  ['restApi', 'webProject', 1, 'hard', null],
  ['authFlow', 'webProject', 3, 'hard', null],
  ['navbarBug', 'webProject', 0, 'easy', 0],
  ['socialPosts', 'marketing', 0, 'easy', null],
  ['campaignReport', 'marketing', 5, 'medium', null],
  ['pushNotifications', 'mobileApp', 7, 'hard', null],
  ['appIcons', 'mobileApp', -1, 'easy', 1],
  ['wireframes', 'uxDesign', 2, 'medium', null],
  ['interviews', 'uxDesign', -3, 'medium', 3],
];

export const getDemoTasks = () =>
  DEMO_TASKS.map(([key, assignmentKey, dueIn, difficulty, doneAgo], i) => {
    const assignment = DEMO_ASSIGNMENTS.find((a) => a.key === assignmentKey)!;
    const due = format(addDays(today, dueIn));
    return {
      id: `demo-task-${i + 1}`,
      title: `${t(`tasks.${key}`)}${suffix()}`,
      assignment: t(`assignments.${assignmentKey}`),
      workspace_id: assignment.workspace_id,
      completed: doneAgo !== null,
      due_date: due,
      deadline: due,
      created_at: format(addDays(today, Math.min(dueIn, 0) - 5)),
      difficulty,
      completed_at: doneAgo !== null ? format(addDays(today, -doneAgo)) : null,
    };
  });

// Demo notes are written in Markdown so the Obsidian-style editor shows headings,
// task lists, tables and code. `assignment` is the folder name shown in the sidebar.
const DEMO_NOTES_CONTENT = {
  en: {
    math: 'Advanced Mathematics',
    web: 'Web Project',
    notes: [
      {
        title: 'Important formulas',
        folder: 'math',
        body: `Quick reference for the midterm. Review it before the **Calculus** session.

## Integration by parts

\`∫ u dv = uv − ∫ v du\`

Pick \`u\` with the **LIATE** rule: Logarithmic, Inverse trig, Algebraic, Trig, Exponential.

## Chain rule

If \`y = f(g(x))\` then \`y' = f'(g(x)) · g'(x)\`.

## Common derivatives

| Function | Derivative |
| --- | --- |
| \`sin x\` | \`cos x\` |
| \`eˣ\` | \`eˣ\` |
| \`ln x\` | \`1/x\` |

## To review

- [x] Integration by parts
- [x] Chain rule
- [ ] Taylor series
- [ ] Practice exam 2019
`,
      },
      {
        title: 'Design ideas',
        folder: 'math',
        body: `> Notes for the **modeling project**: keep the architecture simple first, optimize later.

## Options

1. **MVC**: easy to explain, good for the first version.
2. **Microservices**: only if the team grows.

## Example

\`\`\`ts
// Keep the data layer behind one interface
interface Repository<T> {
  get(id: string): Promise<T>
  save(item: T): Promise<void>
}
\`\`\`

## Next steps

- [ ] Sketch the data model
- [ ] Compare MVC vs microservices
- [ ] Present to the group on Friday
`,
      },
      {
        title: 'Client meeting',
        folder: 'web',
        body: `**Date:** next Friday · **Topic:** new payment module

## Requirements

- Accept card and bank transfer
- Send a receipt by email
- Refunds within 14 days

## Decisions

| Item | Owner | Status |
| --- | --- | --- |
| API design | Me | In progress |
| UI mockups | Sam | Done |
| Payment provider | Client | Pending |

## Action items

- [x] Send the meeting summary
- [ ] Draft the REST API
- [ ] Confirm the deadline
`,
      },
    ],
  },
  es: {
    math: 'Matemáticas Avanzadas',
    web: 'Proyecto Web',
    notes: [
      {
        title: 'Fórmulas importantes',
        folder: 'math',
        body: `Referencia rápida para el parcial. Repásala antes de la sesión de **Cálculo**.

## Integración por partes

\`∫ u dv = uv − ∫ v du\`

Elige \`u\` con la regla **LIATE**: Logarítmica, Inversa trigonométrica, Algebraica, Trigonométrica, Exponencial.

## Regla de la cadena

Si \`y = f(g(x))\` entonces \`y' = f'(g(x)) · g'(x)\`.

## Derivadas comunes

| Función | Derivada |
| --- | --- |
| \`sin x\` | \`cos x\` |
| \`eˣ\` | \`eˣ\` |
| \`ln x\` | \`1/x\` |

## Por repasar

- [x] Integración por partes
- [x] Regla de la cadena
- [ ] Series de Taylor
- [ ] Examen de práctica 2019
`,
      },
      {
        title: 'Ideas de diseño',
        folder: 'math',
        body: `> Notas del **proyecto de modelado**: primero una arquitectura simple, optimizar después.

## Opciones

1. **MVC**: fácil de explicar, bueno para la primera versión.
2. **Microservicios**: solo si el equipo crece.

## Ejemplo

\`\`\`ts
// Mantén la capa de datos detrás de una interfaz
interface Repository<T> {
  get(id: string): Promise<T>
  save(item: T): Promise<void>
}
\`\`\`

## Siguientes pasos

- [ ] Dibujar el modelo de datos
- [ ] Comparar MVC y microservicios
- [ ] Presentar al grupo el viernes
`,
      },
      {
        title: 'Reunión con el cliente',
        folder: 'web',
        body: `**Fecha:** próximo viernes · **Tema:** nuevo módulo de pagos

## Requisitos

- Aceptar tarjeta y transferencia bancaria
- Enviar el recibo por correo
- Reembolsos en 14 días

## Decisiones

| Punto | Responsable | Estado |
| --- | --- | --- |
| Diseño de la API | Yo | En curso |
| Maquetas de la UI | Sam | Hecho |
| Proveedor de pagos | Cliente | Pendiente |

## Pendientes

- [x] Enviar el resumen de la reunión
- [ ] Redactar la API REST
- [ ] Confirmar la fecha límite
`,
      },
    ],
  },
} as const;

export const getDemoNotes = () => {
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'en').startsWith('es') ? 'es' : 'en';
  const content = DEMO_NOTES_CONTENT[lang];
  const stamps = [todayStr, todayStr, yesterdayStr];
  return content.notes.map((n, i) => ({
    id: `demo-note-${i + 1}`,
    title: n.title,
    assignment: content[n.folder as 'math' | 'web'],
    description: n.body,
    date: stamps[i] as string,
    created_at: `${stamps[i]}T09:00:00`,
    last_edited: `${stamps[i]}T09:00:00`,
  }));
};

export const getDemoSessions = () => [
  { id: 'demo-session-1', name: `${t('sessions.mathStudy')}${suffix()}`, started_at: todayStr + 'T09:00:00', ended_at: todayStr + 'T10:30:00', duration: '01:30:00', tasks_completed: 2, pomodoros_completed: 3 },
  { id: 'demo-session-2', name: `${t('sessions.webProgramming')}${suffix()}`, started_at: yesterdayStr + 'T14:00:00', ended_at: yesterdayStr + 'T15:00:00', duration: '01:00:00', tasks_completed: 1, pomodoros_completed: 2 },
  { id: 'demo-session-3', name: `${t('sessions.examPrep')}${suffix()}`, started_at: format(addDays(today, -7)) + 'T16:00:00', ended_at: format(addDays(today, -7)) + 'T18:00:00', duration: '02:00:00', tasks_completed: 3, pomodoros_completed: 4 },
  { id: 'demo-session-4', name: `${t('sessions.debugging')}${suffix()}`, started_at: format(addDays(today, -3)) + 'T11:00:00', ended_at: format(addDays(today, -3)) + 'T12:30:00', duration: '01:30:00', tasks_completed: 2, pomodoros_completed: 3 },
  { id: 'demo-session-5', name: `${t('sessions.frameworkResearch')}${suffix()}`, started_at: format(addDays(today, -5)) + 'T08:00:00', ended_at: format(addDays(today, -5)) + 'T09:00:00', duration: '01:00:00', tasks_completed: 1, pomodoros_completed: 2 },
];

export const getDemoHabits = () => [
  {
    id: 'demo-habit-1',
    name: t('habits.study.name'),
    description: t('habits.study.desc'),
    frequency: 'daily',
    target_count: 7,
    current_count: 5,
    color: '#3B82F6',
    icon: '📚',
    workspace_id: 'demo-ws-1',
    created_at: format(addDays(today, -7)),
    completed_dates: [format(addDays(today, -2)), format(addDays(today, -1)), todayStr],
    user_id: 'demo-user',
    completions: {
      [format(addDays(today, -2)) as string]: true,
      [format(addDays(today, -1)) as string]: true,
      [todayStr as string]: true
    } as Record<string, boolean>
  },
  {
    id: 'demo-habit-2',
    name: t('habits.exercise.name'),
    description: t('habits.exercise.desc'),
    frequency: 'daily',
    target_count: 5,
    current_count: 3,
    color: '#10B981',
    icon: '🏃',
    workspace_id: 'demo-ws-1',
    created_at: format(addDays(today, -5)),
    completed_dates: [yesterdayStr, todayStr],
    user_id: 'demo-user',
    completions: {
      [yesterdayStr as string]: true,
      [todayStr as string]: true
    } as Record<string, boolean>
  },
  {
    id: 'demo-habit-3',
    name: t('habits.code.name'),
    description: t('habits.code.desc'),
    frequency: 'daily',
    target_count: 7,
    current_count: 4,
    color: '#8B5CF6',
    icon: '💻',
    workspace_id: 'demo-ws-2',
    created_at: format(addDays(today, -6)),
    completed_dates: [format(addDays(today, -3)), format(addDays(today, -1)), todayStr],
    user_id: 'demo-user',
    completions: {
      [format(addDays(today, -3)) as string]: true,
      [format(addDays(today, -1)) as string]: true,
      [todayStr as string]: true
    } as Record<string, boolean>
  },
  {
    id: 'demo-habit-4',
    name: t('habits.project.name'),
    description: t('habits.project.desc'),
    frequency: 'weekly',
    target_count: 4,
    current_count: 2,
    color: '#F59E0B',
    icon: '📋',
    workspace_id: 'demo-ws-2',
    created_at: format(addDays(today, -14)),
    completed_dates: [format(addDays(today, -7)), format(addDays(today, -14))],
    user_id: 'demo-user',
    completions: {
      [format(addDays(today, -7)) as string]: true,
      [format(addDays(today, -14)) as string]: true
    } as Record<string, boolean>
  },
  {
    id: 'demo-habit-5',
    name: t('habits.reading.name'),
    description: t('habits.reading.desc'),
    frequency: 'weekly',
    target_count: 8,
    current_count: 5,
    color: '#EF4444',
    icon: '📖',
    workspace_id: 'demo-ws-1',
    created_at: format(addDays(today, -21)),
    completed_dates: [format(addDays(today, -7)), format(addDays(today, -3)), todayStr],
    user_id: 'demo-user',
    completions: {
      [format(addDays(today, -7)) as string]: true,
      [format(addDays(today, -3)) as string]: true,
      [todayStr as string]: true
    } as Record<string, boolean>
  }
];

// ---------------------------------------------------------------------------
// Demo study history for Analytics.
// One realistic, deterministic set of sessions (the last ~14 months, never in the future)
// that every stats view derives its numbers from, so totals, charts and lists agree.
// ---------------------------------------------------------------------------

// Small seeded PRNG: same history on every visit, no flicker between renders
const mulberry32 = (seed: number) => () => {
  let s = (seed = (seed + 0x6d2b79f5) | 0);
  s = Math.imul(s ^ (s >>> 15), s | 1);
  s ^= s + Math.imul(s ^ (s >>> 7), s | 61);
  return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
};

const pad = (n: number) => String(n).padStart(2, '0');
const toDuration = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}:00`;

// Probability of studying on a given weekday (Sun..Sat)
const WEEKDAY_ODDS = [0.5, 0.88, 0.85, 0.82, 0.8, 0.55, 0.4];

// Semester rhythm by month (Jan..Dec): exam peaks in Jan and May/Jun, quiet summer and holidays
const MONTH_LOAD = [1.35, 0.9, 1.0, 1.05, 1.25, 1.4, 0.45, 0.35, 0.85, 1.0, 1.1, 1.15];

const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_DAYS = 430;
const STREAK_DAYS = 11; // the most recent days are all active, so the current streak looks alive

let demoLapsCache: { key: string; laps: Lap[] } | null = null;

export const getDemoLaps = (): Lap[] => {
  const now = new Date();
  // Rebuild when the language or the hour changes (today's sessions only appear once they've ended)
  const key = `${i18n.language}|${getLocalDateString(now)}|${now.getHours()}`;
  if (demoLapsCache?.key === key) return demoLapsCache.laps;

  const subjects = [
    { id: 'demo-assignment-a', name: t('assignments.advMath'), color: '#3b82f6', weight: 0.32, names: [t('sessions.mathStudy'), t('tasks.calculus'), t('tasks.theorems')] },
    { id: 'demo-assignment-c', name: t('assignments.physics'), color: '#a855f7', weight: 0.24, names: [t('assignments.physics'), t('sessions.examPrep')] },
    { id: 'demo-assignment-b', name: t('assignments.webProject'), color: '#22c55e', weight: 0.24, names: [t('sessions.webProgramming'), t('sessions.debugging'), t('sessions.frameworkResearch')] },
    { id: 'demo-assignment-e', name: t('assignments.history'), color: '#f59e0b', weight: 0.2, names: [t('assignments.history'), t('sessions.examPrep')] },
  ];

  const rand = mulberry32(20260901);
  const pickSubject = () => {
    let r = rand();
    for (const s of subjects) {
      if ((r -= s.weight) <= 0) return s;
    }
    return subjects[0]!;
  };

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const raw: Omit<Lap, 'session_number'>[] = [];

  for (let back = HISTORY_DAYS; back >= 0; back--) {
    const day = new Date(todayStart.getTime() - back * DAY_MS);
    const load = MONTH_LOAD[day.getMonth()] ?? 1;
    // Habits build up over time: the oldest months are a little lighter than recent ones
    const growth = 0.75 + 0.35 * (1 - back / HISTORY_DAYS);
    const odds = Math.min(0.97, (WEEKDAY_ODDS[day.getDay()] ?? 0.7) * Math.min(1.15, load + 0.1));
    const forced = back < STREAK_DAYS;
    // Draw even when forced so the sequence doesn't depend on today's date
    const studies = rand() < odds;
    if (!studies && !forced) continue;

    const count = Math.max(1, Math.round((1 + rand() * 2.2) * Math.min(load, 1.3) * growth));
    // Spread the day's sessions out from a morning or afternoon start
    let hour = 8 + Math.floor(rand() * 6);
    for (let i = 0; i < count && hour < 22; i++) {
      const minute = [0, 10, 15, 30, 40, 45][Math.floor(rand() * 6)] ?? 0;
      const base = 25 + rand() * 95 * Math.min(load, 1.3) * growth;
      const durMin = Math.max(20, Math.round(base / 5) * 5);
      const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);
      const end = new Date(start.getTime() + durMin * 60000);
      hour += Math.ceil(durMin / 60) + 1 + Math.floor(rand() * 3);
      if (end > now || end.getDate() !== start.getDate()) continue;

      const subject = pickSubject();
      const name = subject.names[Math.floor(rand() * subject.names.length)] ?? subject.name;
      raw.push({
        id: `demo-lap-${getLocalDateString(start)}-${i}`,
        user_id: 'demo-user',
        created_at: start.toISOString(),
        started_at: start.toISOString(),
        ended_at: end.toISOString(),
        duration: toDuration(durMin),
        name,
        tasks_completed: Math.floor(rand() * (durMin > 60 ? 4 : 2)),
        pomodoros_completed: Math.floor(durMin / 30),
        session_assignment: subject.name,
        subject_id: subject.id,
        subject_name: subject.name,
        subject_color: subject.color,
        type: 'study',
        workspace_id: 'demo-ws-1',
      });
    }
  }

  // Newest first, like the real list; numbered in chronological order
  const laps: Lap[] = raw
    .map((lap, i) => ({ ...lap, session_number: i + 1 }))
    .reverse();
  demoLapsCache = { key, laps };
  return laps;
};
