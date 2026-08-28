# My Assistant

Your Intelligent Office Work Companion — Next.js + TypeScript + Tailwind + Supabase.

## 1. Install & run

```bash
npm install
npm run dev
```

Open http://localhost:3000 — it redirects to `/login` if you're signed out,
or `/dashboard` if you're signed in.

## 3. Gemini — AI task extraction

`.env.local` has your Gemini key wired in as `GEMINI_API_KEY`, used only by
`app/api/ai/extract/route.ts` (server-side, never exposed to the browser).

Confirmed from your Google AI Studio console screenshot — this is a real
`AQ.`-prefixed Gemini API key (Google issues these alongside the older
`AIzaSy...` format), so it should work as-is. The model name is
configurable too: `GEMINI_MODEL=gemini-2.0-flash` in `.env.local` — change
it if that model isn't available on your key (check
https://aistudio.google.com for the current model list).

### What the AI Command Center actually does now

Type a message like *"Boss asked me to finish the promo video by tomorrow
evening"* and it will:
1. Call Gemini with your current active tasks as context
2. Get back a structured intent (`CREATE_TASK` / `COMPLETE_TASK` / `QUERY` / `GENERAL`)
3. For `CREATE_TASK` — show an extraction card; **Confirm & Save** writes a
   real row to the `tasks` table
4. For `COMPLETE_TASK` — tries to match an existing task by title and marks
   it completed automatically
5. For `QUERY`/`GENERAL` — just replies conversationally, grounded in your
   real task list
6. Every exchange is logged to the `ai_conversations` table

## 4. Supabase — already wired up

`.env.local` already has your project's URL and **anon key** filled in
(the anon key is meant to be public — it's the browser-safe key, and every
table is locked down with Row Level Security, so it can never read another
user's data on its own).

```
NEXT_PUBLIC_SUPABASE_URL=https://kehugmiiengrypbweiva.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
```

### Run the database schema (one-time)

1. Open your project at https://supabase.com/dashboard
2. Go to **SQL Editor → New query**
3. Paste the contents of `supabase/schema.sql` and click **Run**

This creates: `profiles`, `projects`, `tasks`, `subtasks`, `notes`,
`reminders`, `focus_sessions`, `task_activity`, `ai_conversations` — every
table has Row Level Security enabled so each user only ever sees their own
rows. A trigger auto-creates a `profiles` row the moment someone signs up.

### Turn on email sign-in

In the dashboard: **Authentication → Providers → Email** should already be
on by default. Two settings worth checking:

- **Authentication → URL Configuration → Site URL** — set to
  `http://localhost:3000` for local dev (add your real domain later).
- **Authentication → URL Configuration → Redirect URLs** — add
  `http://localhost:3000/auth/callback` (and your production URL later).
  This is where Supabase sends people after they click the confirmation
  email link, or finish a Google/Apple sign-in.
- **Authentication → Email → Confirm email** — if this is ON (default),
  new users must click a confirmation link before they can sign in; the
  signup page already shows a "check your inbox" screen for that case. Turn
  it OFF while testing if you want instant sign-in with no email step.

### Optional — Google sign-in

The login/signup pages already call `supabase.auth.signInWithOAuth({ provider: "google" })`.
To make the button work: **Authentication → Providers → Google** → add your
Google OAuth Client ID/Secret (from Google Cloud Console). Apple sign-in
follows the same pattern under **Providers → Apple**.

## 5. What's connected vs. still mock data

**Fully working, database-backed:**
- Auth (login/signup/sign-out, session refresh middleware)
- **Tasks** — real CRUD: list, quick-add, toggle complete, all read/written
  from the `tasks` table. Home and Analytics stats are computed live from
  this same data (no more fake numbers).
- **Notes** — real create + list from the `notes` table
- **Projects** — real create + list from the `projects` table (progress %
  is stored but not yet auto-calculated from linked tasks — see Next steps)
- **Reminders** — click the bell icon on any task in Tasks to set a
  reminder (writes to the `reminders` table); the notification bell in the
  topbar lists upcoming ones with a dismiss button
- **AI Command Center** — real Gemini calls, real task creation/completion
  (see section 3 above)

**Still illustrative / mock data:**
- **Calendar** — static week view, not yet driven by real task due-dates
- **Voice orb screen** — visual only; no speech-to-text/text-to-speech yet.
  Real-time voice (the full spec's "Talk to My Assistant" feature) needs a
  separate streaming pipeline — browser Speech Recognition or a Realtime
  API — and is a bigger follow-up piece, not something an API key alone
  covers.
- Focus Mode timer, subtask generation, work history, actual notification
  delivery (push/email — reminders currently only show up when you open the
  app), PWA/offline support — not built yet

## 6. Structure

```
app/
  page.tsx            → redirects to /login or /dashboard
  login/page.tsx       → sign-in form (Supabase Auth)
  signup/page.tsx       → sign-up form (Supabase Auth)
  dashboard/page.tsx   → auth-guarded, fetches real tasks/notes, renders AppShell
  auth/callback/route.ts → handles email-confirm / OAuth redirect
  api/ai/extract/route.ts → Gemini call: intent + task extraction
components/
  auth/                → AuthLayout, AuthInput, SocialButton, PasswordStrength
  layout/               → Sidebar, Topbar, MobileNav, AppShell, UserMenu
  views/                → Home, Tasks, AI, Calendar, Projects, Notes, Analytics
  voice/                → VoiceOverlay (animated orb, visual only)
  ui/                   → Card, Pill, Tile, TaskRow
lib/
  supabase/             → client.ts (browser), server.ts (SSR), middleware.ts,
                          database.types.ts (matches schema.sql)
  actions/               → tasks.ts, notes.ts — Server Actions for real CRUD
  format.ts             → DB row → UI Task shape (due-date labels, etc.)
  mock-data.ts, types.ts
supabase/
  schema.sql            → run this in the Supabase SQL Editor
middleware.ts            → refreshes auth session on every request
```

## 7. Next steps

- Auto-calculate project `progress` from its linked tasks (link tasks to a
  project via the existing `project_id` column, then recompute % on toggle)
- Real notification delivery — the `reminders` table + bell UI only show
  reminders while the app is open; wire actual push/email delivery (e.g. a
  scheduled Supabase Edge Function) for reminders to fire when you're away
- Build a real Focus Mode timer writing to `focus_sessions`
- Real-time voice: browser Speech Recognition → `/api/ai/extract` → a
  text-to-speech voice, wired into the existing `VoiceOverlay` component
