-- =====================================================================
-- HITESH SIR — ACCOLADES ADD-ON
-- Run ONCE in Supabase → SQL Editor (after schema.sql). Safe to run again.
-- It ADDS new tables and rules. It does not delete or reset any student
-- data, progress, PDFs or accounts.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PDF TYPE: question paper or study material
-- Existing PDFs are pre-classified from their titles (formula sheets /
-- concept notes = study material). Hitesh can change any of them in admin.
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'papers' and column_name = 'kind'
  ) then
    alter table public.papers
      add column kind text not null default 'question_paper'
      check (kind in ('question_paper', 'study_material'));
    update public.papers set kind = 'study_material'
      where title ~* '(formula|concept|notes|study material|guide|summary|cheat ?sheet)';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. PROGRESS SECURITY FIX
-- Before: a logged-in student could write their own progress rows directly
-- (bypassing the website) and choose any timestamps. Now only the website's
-- server code writes progress, and the DATABASE sets every timestamp.
-- Existing progress rows are not changed.
-- ---------------------------------------------------------------------
revoke insert, update, delete on public.paper_progress from authenticated, anon;
drop policy if exists "progress: insert own" on public.paper_progress;
drop policy if exists "progress: update own" on public.paper_progress;

create or replace function public.touch_progress()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.first_viewed_at := now();
  else
    new.first_viewed_at := old.first_viewed_at;
  end if;
  if new.status = 'completed' then
    if tg_op = 'INSERT' or old.status is distinct from 'completed' then
      new.completed_at := now();
    else
      new.completed_at := old.completed_at;
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. COMPLETION LOG (append-only; survives "Remove as completed")
-- One row each time a paper becomes completed, stamped by the database.
-- The id order is the order the database recorded completions, which
-- decides "first to complete" (The Trailblazer) even for simultaneous clicks.
-- ---------------------------------------------------------------------
create table if not exists public.paper_completion_events (
  id            bigint generated always as identity primary key,
  student_id    uuid not null references public.profiles(id) on delete cascade,
  paper_id      uuid not null references public.papers(id) on delete cascade,
  completed_at  timestamptz not null default now(),
  source        text not null default 'live' check (source in ('live', 'backfill'))
);
create index if not exists completion_events_student_idx on public.paper_completion_events (student_id, completed_at);
create index if not exists completion_events_paper_idx on public.paper_completion_events (paper_id, id);

create or replace function public.log_completion()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    insert into public.paper_completion_events (student_id, paper_id, completed_at, source)
    values (new.student_id, new.paper_id, new.completed_at, 'live');
  end if;
  return new;
end;
$$;
drop trigger if exists log_completion on public.paper_progress;
create trigger log_completion
  after insert or update on public.paper_progress
  for each row execute function public.log_completion();

-- History backfill: one event per currently completed paper, using the
-- completion time already recorded by the portal (oldest first, so ids follow time).
insert into public.paper_completion_events (student_id, paper_id, completed_at, source)
select pp.student_id, pp.paper_id, pp.completed_at, 'backfill'
from public.paper_progress pp
where pp.status = 'completed' and pp.completed_at is not null
  and not exists (
    select 1 from public.paper_completion_events e
    where e.student_id = pp.student_id and e.paper_id = pp.paper_id
  )
order by pp.completed_at, pp.student_id;

-- ---------------------------------------------------------------------
-- 4. ACCOLADE DEFINITIONS
-- ---------------------------------------------------------------------
create table if not exists public.accolades (
  id           text primary key,
  name         text not null,
  category     text not null,
  description  text not null,
  criteria     text not null,
  kind         text not null check (kind in ('permanent', 'dynamic')),
  rarity       text not null check (rarity in ('common', 'uncommon', 'rare', 'exceptional', 'warning')),
  artwork      text not null default '',
  manual_only  boolean not null default false,
  is_enabled   boolean not null default true,
  subject_id   uuid references public.subjects(id) on delete set null,
  sort_order   integer not null default 0,
  updated_at   timestamptz not null default now()
);

insert into public.accolades (id, sort_order, name, category, kind, rarity, manual_only, description, criteria) values
('statistics-specialist', 1, 'Statistics Specialist', 'Subject mastery', 'permanent', 'uncommon', false,
 'Conquered every Statistics resource on the portal.',
 'Complete every question paper AND study-material PDF available in Statistics at the time.'),
('accounts-ace', 2, 'Accounts Ace', 'Subject mastery', 'permanent', 'uncommon', false,
 'Balanced every book in Accounts.',
 'Complete every question paper AND study-material PDF available in Accounts at the time.'),
('macro-master', 3, 'Macro Master', 'Subject mastery', 'permanent', 'uncommon', false,
 'Sees the whole economy, one paper at a time.',
 'Complete every question paper AND study-material PDF available in Macroeconomics at the time.'),
('people-person', 4, 'People Person', 'Subject mastery', 'permanent', 'uncommon', false,
 'Understands organisations and the people in them.',
 'Complete every question paper AND study-material PDF available in OB at the time.'),
('marketing-maven', 5, 'Marketing Maven', 'Subject mastery', 'permanent', 'uncommon', false,
 'Knows exactly how to sell an answer.',
 'Complete every question paper AND study-material PDF available in Marketing at the time.'),
('first-steps', 6, 'First Steps', 'Completion', 'permanent', 'common', false,
 'Every journey starts with one paper.',
 'Complete your first unique question paper.'),
('getting-serious', 7, 'Getting Serious', 'Completion', 'permanent', 'common', false,
 'The practice is starting to add up.',
 'Complete 5 unique question papers across any subjects.'),
('paper-crusher', 8, 'Paper Crusher', 'Completion', 'permanent', 'uncommon', false,
 'Question papers fear this student.',
 'Complete 10 unique question papers.'),
('academic-machine', 9, 'Academic Machine', 'Completion', 'permanent', 'rare', false,
 'Runs on papers and determination.',
 'Complete 20 unique question papers.'),
('all-rounder', 10, 'The All-Rounder', 'Completion', 'permanent', 'rare', false,
 'Strong across the board.',
 'Complete at least one question paper in each of the five subjects (Statistics, Accounts, Macroeconomics, OB, Marketing).'),
('completionist', 11, 'The Completionist', 'Completion', 'permanent', 'exceptional', false,
 'Nothing left undone.',
 'Complete every question paper available on the portal at the time, across all five subjects (study materials not required).'),
('on-fire', 12, 'On Fire', 'Consistency', 'dynamic', 'uncommon', false,
 'Three days in a row and still going.',
 'Complete at least one new question paper on 3 consecutive calendar days (India time). Held while the streak is alive; lost when a day is missed.'),
('unstoppable', 13, 'Unstoppable', 'Consistency', 'dynamic', 'rare', false,
 'A full week of relentless practice.',
 'Complete at least one new question paper on 7 consecutive calendar days (India time). Held while the streak is alive; lost when a day is missed.'),
('early-bird', 14, 'Early Bird', 'Consistency', 'permanent', 'common', false,
 'Up with the sun, paper in hand.',
 'Complete a question paper between 4:00 AM and 7:59 AM (India time).'),
('night-owl', 15, 'Night Owl', 'Consistency', 'permanent', 'common', false,
 'Studying while the world sleeps.',
 'Complete a question paper between 11:00 PM and 3:59 AM (India time).'),
('sprinter', 16, 'The Sprinter', 'Consistency', 'permanent', 'uncommon', false,
 'Five papers. One day. No breaks.',
 'Complete 5 unique question papers within one calendar day (India time).'),
('trailblazer', 17, 'The Trailblazer', 'Competitive', 'permanent', 'rare', false,
 'First through the door.',
 'Be the first student to complete a question paper (decided by the order the server recorded completions).'),
('ahead-of-the-pack', 18, 'Ahead of the Pack', 'Competitive', 'dynamic', 'rare', false,
 'Currently number one on the leaderboard.',
 'Hold rank 1 on the leaderboard. Lost as soon as someone overtakes you.'),
('podium-finisher', 19, 'Podium Finisher', 'Competitive', 'dynamic', 'uncommon', false,
 'Standing on the podium.',
 'Hold a top-3 position on the leaderboard. Lost if you drop below 3rd.'),
('comeback', 20, 'The Comeback', 'Competitive', 'dynamic', 'rare', false,
 'From the back of the pack to the podium.',
 'Climb from outside the top 5 into the top 3. Held while you stay in the top 3; to earn it again you must first fall outside the top 5.'),
('explorer', 21, 'The Explorer', 'Exploration', 'permanent', 'common', false,
 'Curious about everything.',
 'View at least one PDF in each of the five subjects.'),
('scholar', 22, 'The Scholar', 'Exploration', 'permanent', 'uncommon', false,
 'Reads the notes, not just the questions.',
 'Complete at least one study-material PDF in each of the five subjects.'),
('big-brain-energy', 23, 'Big Brain Energy', 'Exploration', 'permanent', 'rare', false,
 'Depth and breadth.',
 'Complete 10 unique question papers, with at least one from each of the five subjects.'),
('jack-of-all-trades', 24, 'Jack of All Trades', 'Exploration', 'permanent', 'rare', false,
 'Serious practice in every subject.',
 'Complete at least 3 unique question papers in EACH of the five subjects.'),
('hidden-gem', 25, 'The Hidden Gem', 'Exploration', 'permanent', 'exceptional', true,
 'Recognised personally by Hitesh Sir.',
 'Awarded only by Hitesh Sir, for something special.'),
('five-star-student', 26, 'The Five-Star Student', 'Special', 'permanent', 'exceptional', false,
 'Mastered every subject.',
 'Earn all five subject accolades: Statistics Specialist, Accounts Ace, Macro Master, People Person and Marketing Maven.'),
('no-looking-back', 27, 'No Looking Back', 'Special', 'permanent', 'rare', false,
 'Fifteen papers down, eyes forward.',
 'Complete 15 unique question papers.'),
('dedicated-one', 28, 'The Dedicated One', 'Special', 'permanent', 'rare', false,
 'Showing up, again and again.',
 'Complete 25 unique PDFs (question papers and study materials combined).'),
('subject-loyalist', 29, 'Subject Loyalist', 'Special', 'permanent', 'uncommon', false,
 'Devoted to one subject.',
 'Complete 5 unique question papers in any one subject.'),
('collector', 30, 'The Collector', 'Special', 'permanent', 'rare', false,
 'A cabinet full of medals.',
 'Earn at least 10 different accolade types (each type counts once).'),
('all-eyes-no-action', 31, 'All Eyes, No Action', 'Just for fun', 'dynamic', 'warning', false,
 'Opens papers. Admires papers. Does not finish papers.',
 'Completed fewer than 50% of the unique question papers you have viewed. Lost as soon as you reach 50%.'),
('insane-skill-issue', 32, 'Insane Skill Issue', 'Just for fun', 'dynamic', 'warning', false,
 'The PDFs are right there…',
 'Viewed fewer than 30% of all PDFs on the portal (question papers and study materials). Lost as soon as you reach 30%.')
on conflict (id) do update
  set name = excluded.name, category = excluded.category, description = excluded.description,
      criteria = excluded.criteria, kind = excluded.kind, rarity = excluded.rarity,
      manual_only = excluded.manual_only, sort_order = excluded.sort_order, updated_at = now();

update public.accolades set artwork = '/accolades/' || id || '.svg' where artwork is distinct from '/accolades/' || id || '.svg';

-- Link the five subject accolades to the existing subjects (only if not linked yet).
update public.accolades a set subject_id = s.id
from public.subjects s
where a.subject_id is null and (
  (a.id = 'statistics-specialist' and s.name ~* 'stat') or
  (a.id = 'accounts-ace'          and s.name ~* 'account') or
  (a.id = 'macro-master'          and s.name ~* 'macro') or
  (a.id = 'people-person'         and (s.name ~* '^ob$' or s.name ~* 'organi[sz]ational')) or
  (a.id = 'marketing-maven'       and s.name ~* 'marketing')
);

-- ---------------------------------------------------------------------
-- 5. EACH STUDENT'S ACCOLADES (one row per student per accolade, never duplicated)
-- ---------------------------------------------------------------------
create table if not exists public.student_accolades (
  student_id        uuid not null references public.profiles(id) on delete cascade,
  accolade_id       text not null references public.accolades(id) on delete cascade,
  is_active         boolean not null default true,
  first_earned_at   timestamptz not null default now(),
  last_earned_at    timestamptz not null default now(),
  times_earned      integer not null default 1 check (times_earned >= 1),
  last_revoked_at   timestamptz,
  revoke_reason     text,
  retroactive       boolean not null default false,   -- granted by the initial historical backfill
  achieved_at       timestamptz,                      -- original achievement time, only when proven by recorded timestamps
  note              text,                             -- reason given by Hitesh Sir (The Hidden Gem)
  updated_at        timestamptz not null default now(),
  primary key (student_id, accolade_id)
);
create index if not exists student_accolades_accolade_idx on public.student_accolades (accolade_id) where is_active;

-- Full award / revocation history (append-only).
create table if not exists public.accolade_events (
  id           bigint generated always as identity primary key,
  student_id   uuid not null references public.profiles(id) on delete cascade,
  accolade_id  text not null references public.accolades(id) on delete cascade,
  event        text not null check (event in ('awarded', 'revoked')),
  via          text not null check (via in ('automatic', 'backfill', 'admin')),
  reason       text,
  created_at   timestamptz not null default now(),
  seen_at      timestamptz   -- when the student was shown the notification
);
create index if not exists accolade_events_student_idx on public.accolade_events (student_id, created_at desc);

-- Per-student engine memory (The Comeback needs to know if you have been outside the top 5).
create table if not exists public.accolade_student_state (
  student_id      uuid primary key references public.profiles(id) on delete cascade,
  last_rank       integer,
  comeback_armed  boolean not null default false,
  updated_at      timestamptz not null default now()
);

-- Engine bookkeeping: lock (so two updates never run at once) and last run time.
create table if not exists public.accolade_engine (
  id              integer primary key default 1 check (id = 1),
  initialized_at  timestamptz,
  last_run_at     timestamptz,
  locked_until    timestamptz,
  lock_token      uuid,
  dirty           boolean not null default false
);
insert into public.accolade_engine (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 6. PERMISSIONS
-- Everyone signed in (active students + Hitesh) may READ definitions and
-- everyone's accolades. NOBODY can write them directly: only the website's
-- trusted server code (secret key) awards, revokes or edits accolades.
-- ---------------------------------------------------------------------
revoke all on public.accolades, public.student_accolades, public.accolade_events,
              public.accolade_student_state, public.accolade_engine,
              public.paper_completion_events from anon, authenticated;

grant select on public.accolades, public.student_accolades to authenticated;
grant select on public.accolade_events to authenticated;

grant all on public.accolades, public.student_accolades, public.accolade_events,
             public.accolade_student_state, public.accolade_engine,
             public.paper_completion_events to service_role;

alter table public.accolades               enable row level security;
alter table public.student_accolades       enable row level security;
alter table public.accolade_events         enable row level security;
alter table public.accolade_student_state  enable row level security;
alter table public.accolade_engine         enable row level security;
alter table public.paper_completion_events enable row level security;

drop policy if exists "accolades: members read" on public.accolades;
create policy "accolades: members read" on public.accolades
  for select to authenticated
  using ((select public.is_admin()) or (is_enabled and (select public.is_active_student())));

drop policy if exists "student accolades: members read" on public.student_accolades;
create policy "student accolades: members read" on public.student_accolades
  for select to authenticated
  using ((select public.is_admin()) or (select public.is_active_student()));

drop policy if exists "accolade events: own or admin" on public.accolade_events;
create policy "accolade events: own or admin" on public.accolade_events
  for select to authenticated
  using ((select public.is_admin()) or student_id = (select auth.uid()));

-- (accolade_student_state, accolade_engine and paper_completion_events have
--  no policies for signed-in users: only server code can touch them.)

-- Done. You should see "Success. No rows returned".
