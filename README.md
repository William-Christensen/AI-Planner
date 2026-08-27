# Planner

An assignment tracker that tells you what to work on, runs short work sessions, and
keeps track of how far through each thing you actually are.

**No API keys. No accounts. No server.** Everything is stored in your own browser.

## What it does

- **Lock screen** — a name and a 4-digit code so your list is yours on a shared computer.
- **Add assignments** — a name, a slider for how long you think it will take, and a due date.
- **Colour coding** — due soonest is red, plenty of time is green, and everything in
  between shades through amber. The colour also accounts for how much work is left, so a
  big untouched assignment turns red earlier than a small one due the same day.
- **Get to work** — it picks the most urgent thing and asks whether a set number of
  minutes, starting now, works for you. Say yes and a timer runs.
- **Progress** — when you stop, it asks whether you finished the whole thing or how much
  is done now. A percentage bar on each assignment follows your answer.
- **Busy times** — the hours each week you cannot work. It warns you when there is not
  enough free time left before something is due.
- **It remembers** — including mid-session. Close the tab in the middle of working, come
  back tomorrow, and it will ask how far you got.

## Running it on your computer

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:3210.

```bash
npm test
```

## Where your data lives

In `localStorage` under the key `planner.v2`, in whichever browser you used. It is never
sent anywhere — there is no server to send it to. Clearing your browser data clears your
assignments, so it is worth knowing that.

The 4-digit code is a lock on a notebook, **not real security**. It stops someone casually
opening your list; it is stored in plain text and anyone who knows browser dev tools could
read past it. Don't reuse a code you use for anything important.

Because each browser has its own storage, your phone and your laptop keep separate lists.
Same-list-everywhere needs accounts and a database.

## How the colours are worked out

`urgency()` in `src/lib/model.ts` returns 0 (calm) to 1 (panic), from the larger of:

- **closeness** — how near the deadline is, saturating about a week out.
- **pressure** — how much of the remaining usable time the remaining work would eat.

That second term is why a six-hour assignment due Friday can be redder than a ten-minute
one due tomorrow. `colorFor()` maps that onto a hue from green (140) to red (0).

## Layout

```
src/lib/model.ts       all the logic — urgency, colours, busy times, sessions
src/lib/model.test.ts  24 tests
src/lib/store.tsx      localStorage, the only place data is written
src/components/Lock    the code screen
src/app/page.tsx       home: the colour-coded list
src/app/add            add an assignment
src/app/work           the session flow
src/app/busy           times you cannot work
```

`model.ts` is plain functions with no React and no storage, which is why it can be tested
properly.
