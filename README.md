# UniTracker

![UniTracker home page](docs/home.png)

**6 apps in 1 — replace your entire productivity stack.**

UniTracker is an open-source, all-in-one app that combines a Pomodoro timer, task manager, calendar, analytics, notes, and habit tracker into a single, cohesive experience. Track your time across every area — work, study, personal projects — all in one place, accessible from any device. No more jumping between tabs and apps.

> In active development since **December 2024**.

---

## Features

### Timers
- **Pomodoro Timer** — Customizable work/break intervals with sound alerts and notifications.
- **Study Timer** — Track total focus time across sessions in any area.
- **Countdown Timer** — Set a target time and count down with alarm support.
- **Timer Sync** — Link timers together so starting one starts the others.
- **Desktop Notifications** — Get alerted when a timer finishes, even in the background.

### Task Management
- **Kanban Board** — Drag-and-drop tasks organized by assignment with pinning, sorting, and difficulty levels.
- **AI Task Creation** — Generate tasks automatically using AI.
- **Assignments** — Group tasks by project or category with progress tracking.
- **Tags & Deadlines** — Flexible labeling and due date support.

### Calendar
- **Month View** — See your tasks laid out by day right on the session page, filtered by workspace.

### Analytics
- **Time Stats** — Visualize tracked hours, pomodoros completed, and session frequency.
- **Streaks** — Track daily consistency and build momentum.
- **Shareable Streak Cards** — Export your study streak as a branded PNG and share it on Discord, WhatsApp, or anywhere.
- **Productivity Trends** — Charts powered by Recharts.

### Notes & Habits
- **Markdown Notes** — Rich text editor with live preview (powered by TipTap).
- **Habit Tracker** — Build habits with daily tracking and streak visualization.

### Noise Generator
- **Ambient Sounds** — Brown noise, rain, ocean waves, and more with individual volume control.
- **Sound Presets** — Save and load your favorite sound combinations.
- **Audio Synthesis** — All sounds generated in-browser using Tone.js — no audio files needed.

### Scratchpad
- **Quick Notes** — A zero-friction notepad on the session page for brain dumps.
- **Checklists** — Turn any line into a checkbox and check items off as you go.
- **Persistent** — Saved locally on every keystroke and synced to your account — it never disappears unless you clear it.

### Other
- **Dark Mode** — Full theme support with CSS custom properties.
- **Custom Accent Color** — Pick the app's accent color to make it yours.
- **Offline Support** — Install as a PWA and use without a connection. Data syncs when you're back online.
- **Data Export** — Export your data as CSV, PDF, or JSON.
- **Cross-Platform** — Web, Android (via Capacitor), and installable PWA.

---

## Tech Stack

| Category | Technology |
| --- | --- |
| **Framework** | React 19 with TypeScript (strict) |
| **Build Tool** | Vite 7 (SWC) |
| **Styling** | Tailwind CSS 4 + HeroUI, CSS custom properties for theming |
| **State** | Zustand (client state) + TanStack Query (server state) |
| **Forms & Validation** | React Hook Form + Zod |
| **Routing** | React Router v7 |
| **Backend & Auth** | Supabase (PostgreSQL, Auth, Realtime) |
| **Charts** | Recharts |
| **Rich Text** | TipTap |
| **Audio** | Tone.js (Web Audio API) |
| **AI** | Google Gemini (`@google/genai`) |
| **Email** | React Email + Resend API |
| **i18n** | i18next (English, Spanish, Hindi) |
| **Observability** | PostHog, Sentry, Vercel Analytics |
| **PWA** | vite-plugin-pwa |
| **Mobile** | Capacitor (Android) |
| **Testing** | Vitest + Testing Library (unit), Playwright (E2E) |
| **Code Quality** | ESLint 9, knip, Husky + lint-staged |
| **Icons** | Lucide React |
| **Deployment** | Vercel |

---

## Architecture

The code in `src/` is organized **by feature**: everything a feature needs (its page, components, hooks and modals) lives together under `src/features/<feature>/`. Code used by several features lives in `src/shared/`, and the data layer (services, store, schemas) is shared app-wide.

- **`src/features/`** — One folder per feature (`tasks`, `session`, `notes`, `habits`, `stats`, `workspaces`, `settings`, `profile`, `auth`, `landing`, …). Routes are lazy-loaded per feature.
- **`src/shared/`** — Cross-feature building blocks: UI primitives, layout (sidebar, footer), the `BaseModal` system, the rich-text editor, generic hooks and utilities.
- **`src/services/`** — Supabase data access, one service per domain (`TaskService`, `StudyService`, …).
- **`src/store/`** — Zustand store with selective subscription hooks (`useTasks`, `useWorkspace`, `useUi`, …) to minimize re-renders.
- **`src/schemas/`** — Zod schemas; the domain types in `src/types/` are inferred from them.
- **`src/lib/`** — Infrastructure clients (Supabase, React Query).
- **`api/`** — Vercel serverless functions (AI task generation via Gemini, transactional email).

Theming uses **CSS custom properties** defined in `src/index.css` (`--bg-primary`, `--text-primary`, `--accent-primary`, …) for light/dark modes and custom accent colors. Data is persisted in **Supabase** for signed-in users, with a localStorage fallback for offline and demo mode.

---

## Getting Started

### Prerequisites

- **Node.js** 18+ (or [Bun](https://bun.sh))
- A Supabase project for auth and data (or run in demo mode without one)

### Installation

```bash
# Clone the repository
git clone https://github.com/rickypcyt/unitracker.git
cd unitracker

# Install dependencies
bun install
# or: npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your Supabase URL and anon key

# Start the dev server
bun run dev
# or: npm run dev
```

### Available Scripts

| Script | Description |
| --- | --- |
| `dev` | Start Vite dev server |
| `dev:fast` | Fast dev mode (skips type checking) |
| `build` | Production build |
| `build:analyze` | Build with bundle visualizer |
| `type-check` | Run TypeScript compiler in check mode |
| `lint` | Run ESLint |
| `lint:fix` | Run ESLint with auto-fix |
| `knip` | Find unused files, exports and dependencies |
| `test` | Run unit tests (Vitest) |
| `test:watch` | Run tests in watch mode |
| `test:e2e` | Run Playwright E2E tests |
| `android:build` | Build Android APK via Capacitor |

---

## Project Structure

```
unitracker/
├── src/
│   ├── features/
│   │   ├── session/      # Timers (Pomodoro, Study, Countdown), noise, scratchpad
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── modals/
│   │   │   └── SessionPage.tsx
│   │   ├── tasks/        # Kanban board, task forms, AI task creation (ai/)
│   │   ├── notes/        # Markdown notes
│   │   ├── habits/       # Habit tracker
│   │   ├── stats/        # Analytics, charts, leaderboard
│   │   ├── workspaces/   # Workspaces and members
│   │   ├── settings/     # Settings, theming, changelog, data import/export
│   │   ├── profile/      # Profile and friends
│   │   ├── auth/         # Login, invites, referrals
│   │   ├── landing/      # Marketing and SEO pages
│   │   ├── demo/         # Demo mode (no account needed)
│   │   ├── onboarding/   # Product tour
│   │   ├── admin/        # Admin dashboard
│   │   └── legal/        # Terms and privacy
│   ├── shared/
│   │   ├── components/   # ui/, layout/, modals/, editor/
│   │   ├── context/      # Navigation context
│   │   ├── hooks/        # Generic hooks (useLocalStorage, useMediaQuery, …)
│   │   └── utils/        # Date/time helpers, notifications, haptics
│   ├── services/         # Supabase data access per domain
│   ├── store/            # Zustand global store
│   ├── schemas/          # Zod schemas
│   ├── types/            # Domain types
│   ├── lib/              # Supabase and React Query clients
│   ├── i18n/             # Translations (en, es, hi)
│   ├── emails/           # React Email templates
│   ├── App.tsx
│   └── main.tsx
├── api/                  # Vercel serverless functions (AI, email)
├── e2e/                  # Playwright E2E tests
├── supabase/             # Database migrations
├── scripts/              # Maintenance scripts (OG image, screenshots)
├── public/               # Static assets (icons, sounds)
└── docs/                 # README screenshots
```

---

## Roadmap

UniTracker has been in continuous development since December 2024. Upcoming priorities include:

- iOS support via Capacitor
- Live collaborative focus sessions
- Advanced analytics with custom date ranges
- Note templates and linking
- Calendar integrations beyond Google

---

## Contributing

Contributions are welcome! This is an open-source project — feel free to open issues, submit PRs, or suggest features.

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (Husky will run lint-staged on commit)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---


## Support & Feedback

- **Discord community:** [https://discord.gg/8sRswbPQQm](https://discord.gg/8sRswbPQQm)
- **GitHub Issues:** [https://github.com/rickypcyt/unitracker/issues](https://github.com/rickypcyt/unitracker/issues)

---

## License

UniTracker is licensed under the [GNU Affero General Public License v3.0](LICENSE). You can use, change and share it, but if you distribute a modified version or run one as a service, you must publish its source code under the same license.

---

Made with ❤️ for anyone who wants to track their time. Open source, and always will be.
