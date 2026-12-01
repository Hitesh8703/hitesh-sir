-- =====================================================================
-- Hitesh Sir portal: accolades part 4 (48 accolades, semesters)
-- Run once in the Supabase SQL Editor. Safe to run again: it only ADDS
-- things and never deletes students, progress, awards or history.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. SEMESTERS (academic terms) and which subjects belong to each
-- ---------------------------------------------------------------------
create table if not exists public.academic_terms (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(name) between 1 and 80),
  is_current  boolean not null default false,
  created_at  timestamptz not null default now(),
  closed_at   timestamptz            -- set when the semester ends; its subject set is then frozen
);
create unique index if not exists academic_terms_one_current on public.academic_terms ((true)) where is_current;

create table if not exists public.term_subjects (
  term_id     uuid not null references public.academic_terms(id) on delete cascade,
  subject_id  uuid not null references public.subjects(id) on delete cascade,
  added_at    timestamptz not null default now(),
  primary key (term_id, subject_id)
);

alter table public.subjects  add column if not exists archived_at timestamptz;
alter table public.profiles  add column if not exists term_id uuid references public.academic_terms(id) on delete set null;
alter table public.accolades add column if not exists term_id uuid references public.academic_terms(id) on delete set null;
-- When the engine finished the historical backfill for this accolade (null = still to do).
alter table public.accolades add column if not exists backfilled_at timestamptz;
-- Semester and subject set used when a permanent award was earned.
alter table public.student_accolades add column if not exists context jsonb;

-- Seed: the current semester holds today's five subjects and every student.
insert into public.academic_terms (name, is_current)
select 'Semester 3', true
where not exists (select 1 from public.academic_terms);

insert into public.term_subjects (term_id, subject_id)
select t.id, s.id
from public.academic_terms t cross join public.subjects s
where t.name = 'Semester 3'
  and not exists (select 1 from public.term_subjects ts where ts.term_id = t.id)
on conflict do nothing;

update public.profiles
set term_id = (select id from public.academic_terms where is_current)
where role = 'student' and term_id is null;

update public.accolades
set term_id = (select id from public.academic_terms where is_current)
where category = 'Subject mastery' and term_id is null;

-- The original 33 accolades were already backfilled when accolades were initialised.
update public.accolades
set backfilled_at = coalesce((select initialized_at from public.accolade_engine where id = 1), now())
where backfilled_at is null
  and id not in ('fresh-off-the-press', 'perfect-ledger', 'triple-threat', 'full-spectrum', 'rapid-response',
                 'deep-end', 'double-century', 'subject-marathon', 'early-adopter', 'last-piece', 'finisher',
                 'subject-circuit', 'comeback-reader', 'ninety-club', 'weekend-warrior', 'full-circle-finisher');

-- "Every subject" accolades now use each student's own semester subjects
-- (a subject counts once it has enough PDFs of the needed type).
update public.accolades set criteria = 'Complete at least one question paper in every subject of your semester.' where id = 'all-rounder';
update public.accolades set criteria = 'Complete every question paper available in your semester''s subjects at the time (study materials not required).' where id = 'completionist';
update public.accolades set criteria = 'View at least one PDF in every subject of your semester.' where id = 'explorer';
update public.accolades set criteria = 'Complete at least one study-material PDF in every subject of your semester.' where id = 'scholar';
update public.accolades set criteria = 'Complete 10 unique question papers, with at least one from every subject of your semester.' where id = 'big-brain-energy';
update public.accolades set criteria = 'Complete at least 3 unique question papers in EVERY subject of your semester.' where id = 'jack-of-all-trades';
update public.accolades set criteria = 'Earn every subject-mastery accolade of your semester.' where id = 'five-star-student';

-- ---------------------------------------------------------------------
-- 2. SIXTEEN NEW ACCOLADES
-- Added SWITCHED OFF: they stay invisible until their artwork is installed.
-- Switching one on runs its historical backfill automatically.
-- ---------------------------------------------------------------------
insert into public.accolades (id, sort_order, name, category, kind, rarity, manual_only, is_enabled, artwork, description, criteria) values
('fresh-off-the-press', 34, 'Fresh Off the Press', 'Competitive', 'permanent', 'rare', false, false, '/accolades/fresh-off-the-press.png',
 'Among the very first to tackle a brand-new paper.',
 'Be one of the first three students to complete a newly published question paper, within 24 hours of it being published.'),
('perfect-ledger', 35, 'The Perfect Ledger', 'Consistency', 'dynamic', 'rare', false, false, '/accolades/perfect-ledger.png',
 'Nothing opened is ever left unfinished.',
 'Complete every PDF you have viewed (question papers and study materials): exactly 100%. At least one PDF viewed.'),
('triple-threat', 36, 'Triple Threat', 'Consistency', 'permanent', 'uncommon', false, false, '/accolades/triple-threat.png',
 'Three subjects conquered in a single day.',
 'Complete question papers from three different subjects on the same calendar day (India time).'),
('full-spectrum', 37, 'The Full Spectrum', 'Exploration', 'permanent', 'rare', false, false, '/accolades/full-spectrum.png',
 'Practised and studied across your whole semester.',
 'Complete at least one question paper AND one study-material PDF in every subject of your semester.'),
('rapid-response', 38, 'The Rapid Response', 'Competitive', 'permanent', 'rare', false, false, '/accolades/rapid-response.png',
 'On it the moment it lands.',
 'Complete a question paper within 60 minutes of it being published.'),
('deep-end', 39, 'The Deep End', 'Exploration', 'permanent', 'uncommon', false, false, '/accolades/deep-end.png',
 'Dived deep into the study material.',
 'Complete 10 study-material PDFs, covering at least three different subjects of your semester.'),
('double-century', 40, 'The Double Century', 'Completion', 'permanent', 'exceptional', false, false, '/accolades/double-century.png',
 'Fifty PDFs finished. Legendary.',
 'Complete 50 different PDFs in total (question papers and study materials).'),
('subject-marathon', 41, 'The Subject Marathon', 'Consistency', 'permanent', 'rare', false, false, '/accolades/subject-marathon.png',
 'Five papers, one subject, one day.',
 'Complete five question papers of the same subject within any 24 hours (a rolling window, not a calendar day).'),
('early-adopter', 42, 'The Early Adopter', 'Competitive', 'permanent', 'exceptional', false, false, '/accolades/early-adopter.png',
 'Always first through the door.',
 'Five times, be one of the first five students to complete a newly published PDF, within 24 hours of it being published.'),
('last-piece', 43, 'The Last Piece', 'Special', 'permanent', 'exceptional', false, false, '/accolades/last-piece.png',
 'Completed the puzzle for everyone.',
 'Complete the last question paper on the portal that nobody had completed yet, so that every question paper has been completed by someone.'),
('finisher', 44, 'The Finisher', 'Consistency', 'dynamic', 'uncommon', false, false, '/accolades/finisher.png',
 'Starts things and finishes them.',
 'Keep 90% or more of the PDFs you have viewed completed (question papers and study materials). At least one PDF viewed.'),
('subject-circuit', 45, 'The Subject Circuit', 'Consistency', 'permanent', 'exceptional', false, false, '/accolades/subject-circuit.png',
 'Every subject, inside 24 hours.',
 'Complete a question paper in every subject of your semester within any 24 hours.'),
('comeback-reader', 46, 'The Comeback Reader', 'Special', 'permanent', 'rare', false, false, '/accolades/comeback-reader.png',
 'Came back and finished what was left behind.',
 'Complete five PDFs that you had opened but left unfinished for at least seven full calendar days.'),
('ninety-club', 47, 'The 90 Club', 'Consistency', 'dynamic', 'exceptional', false, false, '/accolades/ninety-club.png',
 'Ninety percent, in every single subject.',
 'In every subject of your semester, view at least five PDFs and keep 90% or more of them completed.'),
('weekend-warrior', 48, 'The Weekend Warrior', 'Consistency', 'permanent', 'uncommon', false, false, '/accolades/weekend-warrior.png',
 'Weekends are for winning.',
 'Complete eight different PDFs between Saturday 00:00 and Sunday 23:59 (India time) of the same weekend.'),
('full-circle-finisher', 49, 'The Full-Circle Finisher', 'Consistency', 'dynamic', 'exceptional', false, false, '/accolades/full-circle-finisher.png',
 'Perfect completion in three subjects at once.',
 'In at least three subjects at the same time, view at least five PDFs and complete every one of them (100%).')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 3. ADMIN AUDIT LOG (semesters, subjects, artwork, mastery accolades)
-- ---------------------------------------------------------------------
create table if not exists public.accolade_admin_audit (
  id          bigint generated always as identity primary key,
  action      text not null check (char_length(action) between 1 and 60),
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. ARTWORK STORAGE for accolades created later (e.g. a new subject's mastery medal)
-- Public read (artwork only, no student data); only server code can upload.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('accolade-art', 'accolade-art', true, 2097152, array['image/png', 'image/webp'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 5. PERMISSIONS: members read semesters; only server code writes anything.
-- ---------------------------------------------------------------------
revoke all on public.academic_terms, public.term_subjects, public.accolade_admin_audit from anon, authenticated;
grant select on public.academic_terms, public.term_subjects to authenticated;
grant all on public.academic_terms, public.term_subjects, public.accolade_admin_audit to service_role;

alter table public.academic_terms       enable row level security;
alter table public.term_subjects        enable row level security;
alter table public.accolade_admin_audit enable row level security;

drop policy if exists "terms: members read" on public.academic_terms;
create policy "terms: members read" on public.academic_terms
  for select to authenticated
  using ((select public.is_admin()) or (select public.is_active_student()));

drop policy if exists "term subjects: members read" on public.term_subjects;
create policy "term subjects: members read" on public.term_subjects
  for select to authenticated
  using ((select public.is_admin()) or (select public.is_active_student()));

-- (accolade_admin_audit has no policy for signed-in users: server code only.)

-- Done. You should see "Success. No rows returned".
