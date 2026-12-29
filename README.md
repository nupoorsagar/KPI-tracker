# KPI Tracker

Open-company objectives and tasks for the Ultralink IT / Smartway Pharma team.
Everyone can see everyone's objectives and task progress. A task can be locked
so its title and notes stay private, while colleagues still see that the work
exists, its status and its due date.

Stack: Next.js 15 (App Router, TypeScript), Tailwind CSS 4, shadcn/ui, Motion,
lucide-react, zod, Supabase (Postgres, Auth, Realtime, RLS).

## Setup

1. **Database.** Already applied to the `kpi-tracker` project
   (`cddjoyjhavfuxstlshsl`). For a new project, run the files in
   `supabase/migrations/` in order in the SQL Editor
   (or `npx supabase link --project-ref <ref>` then `npx supabase db push`).
2. **Check privacy.** Run `supabase/tests/verify_private_task.sql` in the SQL
   Editor. It should end with `ALL CHECKS PASSED`. It runs in a transaction and
   rolls back, so it leaves no data behind.
3. **Auth settings.** In **Authentication → URL Configuration**, set the Site URL
   to your app URL and add `http://localhost:3000/auth/confirm` (and your
   production `/auth/confirm`) to the redirect URLs.
4. **Env.** Copy `.env.local.example` to `.env.local` and fill in the project
   URL and anon (or publishable) key from **Project Settings → API**.
5. **Run.**
   ```bash
   npm install
   npm run dev
   ```

## Confirmation emails

Use the branded template in `supabase/templates/confirm-signup.html`. Paste it
into **Authentication → Emails → Templates → Confirm signup** in Supabase, with
the subject `Confirm your KPI Tracker account`. It needs custom SMTP to be on.

The email links to `/auth/confirm?token_hash=...`, which forwards to
`/auth/verify`: a page with a **Confirm email address** button. The account is
only confirmed when a person presses that button. Mail security scanners
(Microsoft Safe Links, VIPRE, ...) open every link before the recipient does;
if opening the link confirmed it, the scanner would use up the one-time token
and the person's own click would then fail with "link expired".

Set **Authentication → URL Configuration → Site URL** to the app's address
*without* a trailing slash (e.g. `https://kpi-tracker-orpin-seven.vercel.app`).

## How privacy works

| Layer | What it does |
| --- | --- |
| `tasks` | Only non-sensitive metadata (status, due date, privacy flag). Readable by all colleagues and broadcast on realtime. |
| `task_details` | Title and notes. RLS returns a row only to its owner, or to everyone when the task is public. |
| `tasks_feed` view | `security_invoker = true`, so it runs with the caller's RLS. Private `title` and `notes` come back `NULL` for non-owners. |
| Realtime | Only `objectives` and `tasks` are published. The client hook ignores payloads and calls `router.refresh()`, so data is always re-read through RLS. Title edits bump `tasks.updated_at` so others still get a refresh signal. |
| `TaskRow` | When a non-owner gets `is_private && title === null`, it renders the "Confidential work in progress" placeholder. |

Other guarantees enforced in the database:

- Sign-ups (and email changes) are rejected unless the domain is in
  `public.allowed_email_domains`. Add a domain there to allow it, and add it to
  `ALLOWED_EMAIL_DOMAINS` in `src/lib/constants.ts` for the signup form's hint.
- Users can edit only `full_name` and `department` on their own profile, so
  nobody can promote themselves to `admin`.
- Objectives can only link to the owner's own projects. Tasks can only be added
  to the owner's own objectives.
- In `auto` mode, `objectives.progress` is recalculated by a trigger from done
  tasks. In `manual` mode it keeps the value set with the slider.

## Project layout

```
supabase/
  migrations/0001_init_kpi_tracker.sql  schema, triggers, RLS, RPCs, realtime
  tests/verify_private_task.sql         privacy + integrity checks
src/
  actions/            Server Actions (projects, objectives, tasks, auth)
  app/(auth)/         /login, /signup
  app/(app)/          / (Company Pulse), /my-objectives
  app/auth/confirm/   email-confirmation callback
  components/
    pulse/            CompanyPulseBoard
    objectives/       MyObjectives (projects, objectives, slider, + Add task)
    tasks/task-row.tsx
    ui/               shadcn/ui components
  hooks/use-company-pulse-realtime.ts
  lib/supabase/       client.ts, server.ts, middleware.ts
  lib/types/database.ts
```

## Regenerating types

After changing the schema:

```bash
npx supabase gen types typescript --project-id <ref> --schema public > src/lib/types/database.ts
```

Then paste back the "App aliases" section from the bottom of the old file
(`Profile`, `TaskStatus`, `TaskFeedRow`, …). It narrows CHECK-constrained text
columns to their allowed values.

## Adding shadcn/ui components

`components.json` is set up, so `npx shadcn@latest add dialog` (etc.) works.
