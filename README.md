# Twelve Rounds

A 12-week training tracker. Four sessions a week — two gym, one racquet, one conditioning — placed on
whichever days suit, with the week enforced rather than the day.

Stack: Vite + React, Supabase (Postgres + magic-link auth), deployable to Vercel.

---

## Setup

### 1. Create the Supabase project

1. New project at [supabase.com](https://supabase.com).
2. **SQL Editor** → paste all of `schema.sql` → **Run**. That creates five tables, row-level security
   policies, and a weekly-average view.
3. **Project Settings → API** → copy the **Project URL** and the **anon public** key.

The anon key is meant to be in the browser. RLS is what protects your rows — every policy checks
`auth.uid() = user_id`, so the key alone gets nobody anything.

### 2. Configure auth

**Authentication → Providers** → Email should be on, and turn **Confirm email** off if you'd rather
skip the extra click on first sign-in.

**Authentication → URL Configuration** → add your Vercel URL (and `http://localhost:5173` for local
dev) to **Redirect URLs**. Magic links silently fail without this — it's the most common setup
mistake.

### 3. Run it locally

```bash
cp .env.example .env      # then paste your URL and anon key in
npm install
npm run dev
```

### 4. Deploy

```bash
git init && git add -A && git commit -m "Twelve Rounds"
gh repo create twelve-rounds --private --source=. --push
```

Then import the repo in Vercel. Framework preset auto-detects as Vite. Add the two environment
variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) in **Settings → Environment Variables**,
then deploy. Add the deployed URL to Supabase's Redirect URLs.

On your phone: open the URL in Safari or Chrome → **Add to Home Screen**. It runs full-screen with no
browser chrome, which is what the layout is built for.

---

## How the data is laid out

| Table | Holds | Key |
|---|---|---|
| `settings` | Start date, optional-lift toggle | `user_id` |
| `week_plans` | Which session sits on which weekday, per round | `user_id, round` |
| `session_logs` | Done flag, per-exercise weight and set count, variant | `user_id, round, session_type` |
| `habit_logs` | The five daily ticks | `user_id, log_date` |
| `weigh_ins` | One row per weigh-in | `user_id, log_date` |

**Session logs are keyed by session type, not weekday.** Moving Gym A from Monday to Wednesday keeps
its logged weights — the alternative loses your history every time life reshuffles a week.

`week_plans.plan` is JSONB shaped `{ "gymA": 0, "gymB": 3, "play": 1, "cond": 5 }`, where 0 is Monday.
A missing key means that session isn't placed yet, which is what drives the "still to fit" warning.

### Writes

`src/lib/useTracker.js` keeps local state as the source of truth for the UI and batches writes on a
700ms debounce, so tapping four set pips sends one upsert rather than four and never blocks on the
network. Pending writes also flush on tab-hide and `pagehide`, so backgrounding the app mid-session
doesn't lose the last few taps.

---

## Things you might want to change

- **Program content** lives entirely in `src/program.js` — exercises, rep schemes, habits,
  conditioning options, target weight. Editing that array is enough; nothing else needs touching.
- **Week 13 and beyond.** `TOTAL_WEEKS` is 12 and the `round` columns have a `check (round between 1
  and 12)` constraint. Raising the limit means changing both.
- **Bundle size.** The build warns at ~767kB, almost all Recharts. Fine for a personal app; if it
  bothers you, lazy-load the Weight view.

## A caveat worth knowing

There's no conflict resolution. If you edit the same session on two devices while one is offline,
last write wins. For one person logging one session at a time that's the right amount of machinery —
just don't expect it to merge.
# fitness-app
