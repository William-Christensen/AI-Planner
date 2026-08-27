# Planner

An AI college planner that answers one question: **given everything I have going on,
what should I work on right now?**

It ranks work by whether it still *fits* in the time you actually have — not by
deadline order — and builds a day around your real calendar.

## Status

| Phase | State |
|---|---|
| 1 · Project setup (Next.js, TypeScript, Tailwind, Vitest) | Done |
| 2 · Database schema + Row Level Security | Written, not yet applied to a project |
| 3 · Task system (create, edit, delete, complete) | Done, local mode |
| 4 · Priority engine | Done, 30 tests passing |
| 5 · Availability + scheduling engine | Done, tested |
| 6 · AI planning (estimation, triage, tutor) | Not started |
| 7 · Image upload → tasks | Done. Study guides not started |
| 8–11 · Calendar, Gmail, Canvas, Slack | Not started — each needs credentials |
| 12 · Location and travel | Not started |
| 13–15 · Learning, notifications, polish | Not started |

Nothing above is faked. Anything marked "not started" is absent from the UI or
labelled "Not connected" — there are no mock buttons that pretend to work.

## Running it

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:3210.

With no environment variables set, the app runs in **local mode**: the real priority
engine, the real scheduler, the real UI, seeded with sample coursework, stored in your
browser. A banner says so at all times. This is a working development mode, not a demo
of features that do not exist.

```bash
npm test
```

## How the ranking works

Not a deadline sort. Each task is scored on:

- **pressure** — work remaining ÷ study hours actually left before the deadline, where
  "actually left" means after calendar events, unavailable blocks, and your stated
  realistic focus hours. This is the term that makes a 3-hour task due tomorrow outrank
  a 10-minute task due tonight.
- **urgency** — time to deadline, rising sharply inside the last day.
- **importance** — course importance and task importance.
- **difficulty** — hard work is pulled earlier, because it suffers most when rushed.
- **blocking** — a task that others wait on inherits their urgency.
- **exam prep / needs prep** — scheduled ahead of the deadline rather than against it.
- **overdue** — dominates, ordered shortest-first so you can dig out.

Every term produces a sentence the UI shows the user. If the engine cannot explain a
ranking, that is a bug.

The scheduler never compresses an estimate to make work fit. If five hours of work face
three hours of time, it schedules three and reports the rest as overflow.

## Layout

```
src/lib/core/        pure engine — no I/O, no framework, fully tested
  types.ts           domain types
  availability.ts    free-window maths
  priority.ts        scoring and explanations
  schedule.ts        day plan generation
  core.test.ts       30 tests
src/lib/store.tsx    local-mode data adapter
src/lib/sample.ts    seed coursework
src/app/             routes
src/components/      shared UI
supabase/schema.sql  tables, indexes, RLS, triggers
docs/architecture.md the design and why
```

`src/lib/core` has no knowledge of Canvas, Gmail, Slack, React, or Supabase. That is
deliberate: it is the part worth testing, and it must keep working when an integration
does not.

## What you have to configure

See `.env.example` for the full list with links. Nothing is hard-coded.

**To turn on accounts and sync:** create a Supabase project, run `supabase/schema.sql`
in its SQL editor, and put the project URL and anon key in `.env.local`.

**To turn on image reading:** set **one** AI key in `.env.local`.

- `GEMINI_API_KEY` — free, from aistudio.google.com, needs only a Google account.
  Checked first, because it costs nothing.
- `ANTHROPIC_API_KEY` — paid alternative, from console.anthropic.com.

Both go through the same `readImageAsJson()` interface in `src/lib/ai/providers.ts`,
so switching provider is a key change, not a code change. With neither set, the Upload
page disables itself and explains why — it never fabricates a result.

**To turn on an integration:** each needs its own credentials, listed in `.env.example`.
Canvas is by far the easiest — a personal access token, no OAuth. Slack is the hardest
and may not be possible at all on a school-managed workspace.

## Deploying

1. Push to GitHub.
2. Import the repo in Vercel; it detects Next.js automatically.
3. Add every variable from `.env.example` in Vercel's project settings.
4. In Supabase, set Site URL and Redirect URLs to your Vercel domain.

## Privacy

- OAuth only. The app never asks for a third-party password.
- Tokens live in a table the browser cannot read; the client sees a status view with no
  token columns.
- RLS on every user table — the anon key can only ever act as the signed-in user.
- Location is optional, coarse, and never stored as a trail.
- Email and message bodies are analysed in flight, not retained.
