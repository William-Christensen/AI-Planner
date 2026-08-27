# Architecture

## The shape of the thing

Everything in this product exists to serve one function call:

```
whatShouldIDoNow(tasks, events, availability, location, prefs, now) -> Recommendation
```

Integrations are just ways of filling in `tasks` and `events`. The AI is a way of
filling in the fields we can't observe (how long something takes, whether an email
is actionable). The scheduler is what turns the answer into a day. If the integrations
all break, that function still has to return something useful — which is why the
planning core has no knowledge of Canvas, Gmail, or Slack at all.

```
 ingest            normalize          decide             present
 ────────          ─────────          ──────             ───────
 Canvas    ─┐
 Gmail     ─┤
 Slack     ─┼──►  Task / Event  ──►  priority engine ──►  dashboard
 Calendar  ─┤     (one shape,        scheduler            today's plan
 Images    ─┤      source-tagged)    explainer            task list
 Manual    ─┘                                             study guide / tutor
```

## Layers

**`lib/core/`** — pure TypeScript, no I/O, no framework. Priority scoring, duration
estimation, availability maths, schedule generation, explanation strings. Every
function takes data and `now` as arguments and returns data. This is where the
product actually lives, it is the only part with real unit tests, and it is
deliberately runnable without a database.

**`lib/integrations/`** — one module per external system, each exporting the same
narrow interface: `sync(userId): Promise<{tasks, events, errors}>`. They map foreign
shapes onto our own and are the only files that know a vendor's API exists. A failure
in one returns an error in its slot; it never throws into the dashboard.

**`lib/ai/`** — Claude calls: duration estimation, email/message triage, image
understanding, study guide generation, tutoring. Every function returns a typed result
plus a `confidence`. Prompts live here, not inline in components.

**`app/`** — Next.js App Router. Server Components read data; Server Actions and Route
Handlers write it. Anything touching a token or a service-role key runs server-side
only, never in a client component.

**`lib/data/`** — the repository layer. One adapter talks to Supabase; a second, local
adapter keeps everything in memory with seeded sample data. See below.

## Two decisions worth stating up front

**1. Local mode is a first-class adapter, not a mock.**

`lib/data/` picks its adapter from whether Supabase env vars are present. With no
credentials the app runs fully — real priority engine, real scheduler, real UI, sample
tasks — just with no persistence beyond the browser and no sign-in.

This is not a stub for pretending features work. It exists because the planning core is
the part most worth testing, and it should not require a configured cloud account to
run. It also means the UI can be developed and verified before any OAuth is set up.
The dashboard displays a persistent banner while in local mode so it is never mistaken
for the real thing.

**2. Provenance and confidence are columns, not comments.**

Every task and event carries `source` (canvas / gmail / slack / calendar / image / ai /
user) and a `confidence` (`verified` / `estimated` / `unverified`). The UI renders these.
An AI-estimated duration and a Canvas-published due date must never look alike, and when
a due date cannot be confirmed the app says so rather than inventing one.

`user_edited` on a task exists for the same reason: once a human corrects a field, the
next sync will not silently overwrite it.

## The priority engine

Not a deadline sort. The score combines:

- **pressure** — work remaining ÷ *usable* hours before the deadline, where usable hours
  come from availability minus calendar events minus travel. This is the term that makes
  a 3-hour task due tomorrow outrank a 10-minute task due tonight.
- **urgency** — time to deadline, non-linear, sharply rising inside the last day.
- **weight** — course importance × task importance × user priority.
- **difficulty** — hard work gets pulled earlier, because it degrades most when rushed.
- **blocking** — a task another task depends on inherits its dependant's urgency.
- **prep** — exam prep and "must learn this first" work is scheduled ahead of its
  deadline rather than against it.
- **overdue** — dominates, but ordered by how long it takes to clear, so the user can
  actually dig out.

Every term contributes to a human-readable reason string. If the engine cannot explain
why something ranked first, that is a bug in the engine.

## The scheduler

Takes free windows (availability − events − travel − sleep) and the priority-ranked
tasks, and fills them respecting max session length, breaks, and the user's morning /
evening preferences. It is explicitly allowed to fail: if the work does not fit, it
returns the overflow rather than compressing estimates, and the dashboard says so
plainly. Rescheduling is the same function re-run from `now` — there is no separate
"reshuffle" code path to drift out of sync.

## Data flow for a sync

```
cron / manual  ->  integration.sync()  ->  normalize to Task
                                        -> match on (user_id, source, external_id)
                                        -> if found and user_edited: update only
                                           fields the user has not touched
                                        -> else upsert
                                        -> record what changed for the "why" feed
```

## Security posture

- OAuth only; no third-party passwords are ever collected.
- Tokens live in `integrations`, which the browser cannot read — the client sees the
  `integration_status` view instead, which has no token columns.
- RLS on every user table; the anon key can do nothing but act as the signed-in user.
- Service-role key exists only in server environment variables and is never bundled.
- Location is stored at low precision and only with explicit permission; no trail is kept.
- Email and message bodies are analysed in-flight and not persisted beyond the extracted
  task and a short source reference.
