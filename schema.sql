-- ============================================================
--  Twelve Rounds — Supabase schema
--  Paste this whole file into the Supabase SQL Editor and run it.
-- ============================================================

-- ------------------------------------------------------------
--  settings: one row per user
-- ------------------------------------------------------------
create table if not exists public.settings (
  user_id       uuid primary key references auth.users on delete cascade,
  start_date    date,
  show_optional boolean not null default false,
  updated_at    timestamptz not null default now()
);

-- ------------------------------------------------------------
--  week_plans: which session sits on which weekday, per round
--  plan shape: { "gymA": 0, "gymB": 3, "play": 1, "cond": 5 }
--  (0 = Monday ... 6 = Sunday; a missing key means "not placed")
-- ------------------------------------------------------------
create table if not exists public.week_plans (
  user_id    uuid not null references auth.users on delete cascade,
  round      int  not null check (round between 1 and 12),
  plan       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, round)
);

-- ------------------------------------------------------------
--  session_logs: one row per (round, session type)
--  Keyed by session type rather than weekday, so moving a
--  session to a different day keeps its logged weights.
--  exercises shape: { "A1": { "w": 60, "n": 3 }, ... }
-- ------------------------------------------------------------
create table if not exists public.session_logs (
  user_id      uuid not null references auth.users on delete cascade,
  round        int  not null check (round between 1 and 12),
  session_type text not null check (session_type in ('gymA','gymB','play','cond')),
  done         boolean not null default false,
  exercises    jsonb  not null default '{}'::jsonb,
  variant      text,                       -- e.g. 'kick' | 'run' | 'climb' | 'tennis' | 'padel'
  updated_at   timestamptz not null default now(),
  primary key (user_id, round, session_type)
);

-- ------------------------------------------------------------
--  habit_logs: the daily ticks
-- ------------------------------------------------------------
create table if not exists public.habit_logs (
  user_id  uuid not null references auth.users on delete cascade,
  log_date date not null,
  habits   text[] not null default '{}',
  primary key (user_id, log_date)
);

-- ------------------------------------------------------------
--  weigh_ins: normalised, so you can query and chart it properly
-- ------------------------------------------------------------
create table if not exists public.weigh_ins (
  user_id  uuid not null references auth.users on delete cascade,
  log_date date not null,
  kg       numeric(5,1) not null check (kg > 30 and kg < 250),
  primary key (user_id, log_date)
);

create index if not exists weigh_ins_user_date_idx
  on public.weigh_ins (user_id, log_date);

-- ============================================================
--  Row Level Security — every table is per-user, no exceptions
-- ============================================================
alter table public.settings     enable row level security;
alter table public.week_plans   enable row level security;
alter table public.session_logs enable row level security;
alter table public.habit_logs   enable row level security;
alter table public.weigh_ins    enable row level security;

do $$
declare t text;
begin
  for t in
    select unnest(array['settings','week_plans','session_logs','habit_logs','weigh_ins'])
  loop
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format(
      'create policy own_rows on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t
    );
  end loop;
end $$;

-- ============================================================
--  A weekly-average view — the number that actually matters.
--  Handy for querying outside the app.
-- ============================================================
create or replace view public.weekly_average
with (security_invoker = true) as
select
  w.user_id,
  floor((w.log_date - s.start_date) / 7)::int + 1 as round,
  round(avg(w.kg)::numeric, 1)                   as avg_kg,
  count(*)                                       as weigh_ins
from public.weigh_ins w
join public.settings s on s.user_id = w.user_id
where s.start_date is not null
group by w.user_id, 2
order by 2;
