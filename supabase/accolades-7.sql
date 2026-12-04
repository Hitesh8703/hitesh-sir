-- =====================================================================
-- Hitesh's Portal: accolades part 7 (ten new accolades)
-- Run once in the Supabase SQL Editor (after accolades-6.sql), AFTER the new website version is live.
-- Safe to run again. Nothing is deleted or reset: students, awards, award history, leaderboards,
-- semesters, standings and cards stay exactly as they are.
--
--   1. Server-only records that did not exist before: weekly ranking snapshots, rivalries,
--      the three Vanguard places per semester, and completion frozen when a semester is finalized.
--      They start from today; nothing is made up for the past.
--   2. One more tier tag (Rare Tier).
--   3. The ten new accolades, switched on. The website checks them on its next pass.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. RECORDS (server code only: no signed-in user can read or write these)
-- ---------------------------------------------------------------------

-- When these accolades were introduced, and the last time the leaderboard was recorded.
create table if not exists public.accolade_elite_clock (
  id          integer primary key default 1 check (id = 1),
  started_at  timestamptz not null default now(),
  tracked_at  timestamptz
);

-- Semester positions at the end of each whole week (Monday 00:00, India time). Written once per week.
create table if not exists public.accolade_week_ranks (
  term_id      uuid not null references public.academic_terms(id) on delete cascade,
  week_start   date not null,
  student_id   uuid not null references public.profiles(id) on delete cascade,
  rank         integer not null check (rank >= 1),
  of_total     integer not null check (of_total >= rank),
  viewed       integer not null default 0,
  recorded_at  timestamptz not null default now(),
  primary key (term_id, week_start, student_id)
);
create index if not exists accolade_week_ranks_student_idx on public.accolade_week_ranks (student_id, term_id, week_start);

-- The Challenger: a student who moved above someone at least 5 places above them.
-- broken_at is set the moment they fall below that rival again. Only one open attempt per pair.
create table if not exists public.accolade_rivalries (
  id          bigint generated always as identity primary key,
  term_id     uuid not null references public.academic_terms(id) on delete cascade,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  rival_id    uuid not null references public.profiles(id) on delete cascade,
  gap         integer not null check (gap >= 5),
  since       timestamptz not null default now(),
  broken_at   timestamptz,
  check (student_id <> rival_id),
  check (broken_at is null or broken_at >= since)
);
create unique index if not exists accolade_rivalries_open_idx on public.accolade_rivalries (term_id, student_id, rival_id) where broken_at is null;
create index if not exists accolade_rivalries_student_idx on public.accolade_rivalries (student_id);

-- The Vanguard: places 1 to 3 per semester, one place per student. The keys make a fourth
-- place, or a second place for the same student, impossible.
create table if not exists public.vanguard_claims (
  term_id      uuid not null references public.academic_terms(id) on delete cascade,
  slot         integer not null check (slot between 1 and 3),
  student_id   uuid not null references public.profiles(id) on delete cascade,
  achieved_at  timestamptz not null,
  created_at   timestamptz not null default now(),
  primary key (term_id, slot),
  unique (term_id, student_id)
);

-- Completed and available PDFs per student, frozen in the same step that freezes the standings.
create table if not exists public.term_completion (
  term_id      uuid not null references public.academic_terms(id) on delete cascade,
  student_id   uuid not null references public.profiles(id) on delete cascade,
  completed    integer not null check (completed >= 0),
  available    integer not null check (available >= 0),
  recorded_at  timestamptz not null default now(),
  primary key (term_id, student_id)
);

do $$
declare
  t text;
begin
  foreach t in array array['accolade_elite_clock', 'accolade_week_ranks', 'accolade_rivalries', 'vanguard_claims', 'term_completion'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t); -- no policies: server code only
  end loop;
end;
$$;

-- Hands out the next Vanguard place in a single safe step (null when all three are taken).
create or replace function public.claim_vanguard(p_term uuid, p_student uuid, p_at timestamptz)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  have integer;
  taken integer;
begin
  perform pg_advisory_xact_lock(884207);
  select slot into have from public.vanguard_claims where term_id = p_term and student_id = p_student;
  if have is not null then return have; end if;
  select count(*) into taken from public.vanguard_claims where term_id = p_term;
  if taken >= 3 then return null; end if;
  insert into public.vanguard_claims (term_id, slot, student_id, achieved_at) values (p_term, taken + 1, p_student, p_at);
  return taken + 1;
end;
$$;
revoke all on function public.claim_vanguard(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_vanguard(uuid, uuid, timestamptz) to service_role;

-- When a semester is finalized: completed (same count as its final standings) and available PDFs
-- (in the subjects that count for that semester, exactly as the standings use them).
create or replace function public.record_term_completion()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.finalized_at is null and new.finalized_at is not null then
    insert into public.term_completion (term_id, student_id, completed, available)
    select new.id, st.student_id, st.completed,
           (select count(*)::int from public.papers p
            where exists (select 1 from public.term_subjects ts where ts.term_id = new.id and ts.subject_id = p.subject_id)
               or not exists (select 1 from public.term_subjects ts where ts.subject_id = p.subject_id))
    from public.term_standings st
    where st.term_id = new.id and st.student_id is not null
    on conflict do nothing;
  end if;
  return null;
end;
$$;
revoke all on function public.record_term_completion() from public, anon, authenticated;
drop trigger if exists record_term_completion on public.academic_terms;
create trigger record_term_completion
  after update of finalized_at on public.academic_terms
  for each row execute function public.record_term_completion();

-- ---------------------------------------------------------------------
-- 2. TIER TAG (rarity itself stays calculated from real ownership)
-- ---------------------------------------------------------------------
insert into public.accolade_tags (id, label, description, builtin, sort_order) values
  ('tier-rare', 'Rare Tier', 'Designed as a Rare challenge. Rarity is still calculated from who holds it.', true, 23)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 3. THE TEN NEW ACCOLADES
-- ---------------------------------------------------------------------
insert into public.accolades (id, sort_order, name, category, kind, rarity, manual_only, is_enabled, artwork, description, criteria) values
('vanguard', 70, 'The Vanguard', 'Competitive', 'permanent', 'exceptional', false, true, '/accolades/vanguard.webp',
 'Ahead of everyone, every time.',
 'Be one of the first three students in a semester to complete five different PDFs uploaded that semester, each within 24 hours of its upload. Only three students per semester can earn it. Counts uploads from the day this accolade was introduced.'),
('challenger', 71, 'The Challenger', 'Competitive', 'permanent', 'exceptional', false, true, '/accolades/challenger.webp',
 'Picked a rival above your weight. Beat them.',
 'Through your own activity, move above a student who was at least 5 places above you on the semester leaderboard, then stay above that same student for 2 days (48 hours) in a row. Falling below them ends the attempt. Recorded from the day this accolade was introduced.'),
('pace-setter', 72, 'The Pace Setter', 'Consistency', 'permanent', 'exceptional', false, true, '/accolades/pace-setter.webp',
 'Like clockwork.',
 'Complete at least one PDF you had never completed before on 10 different days within any 14 days in a row (India time). Several on the same day count as one day. Completing a PDF again after undoing it does not count.'),
('benchmark-breaker', 73, 'Benchmark Breaker', 'Special', 'permanent', 'exceptional', false, true, '/accolades/benchmark-breaker.webp',
 'Your old best was just a starting point.',
 'Complete at least 50% more papers this semester than in your previous semester''s final standings, and at least 10 more. Both are needed. Your first semester on the portal does not count.'),
('triple-crown', 74, 'The Triple Crown', 'Special', 'permanent', 'exceptional', false, true, '/accolades/triple-crown.webp',
 'Three subjects. Three crowns.',
 'Reach 100% completion in three different subjects of your semester at the same time. A subject needs at least one PDF to count.'),
('full-spectrum-70', 75, 'Full Spectrum', 'Special', 'permanent', 'exceptional', false, true, '/accolades/full-spectrum-70.webp',
 'Every colour of the course.',
 'Reach at least 70% completion in every subject of your semester that has at least 3 PDFs, all at the same time. Subjects with fewer than 3 PDFs are left out.'),
('clutch', 76, 'The Clutch', 'Special', 'permanent', 'exceptional', false, true, '/accolades/clutch.webp',
 'When the clock ran out, you did not.',
 'Complete at least five PDFs you had never completed before in the final 12 hours before a semester''s official end date. Completions after the end do not count.'),
('marathoner', 77, 'The Marathoner', 'Consistency', 'permanent', 'exceptional', false, true, '/accolades/marathoner.webp',
 'Fifteen papers. Seven days. No stopping.',
 'Complete at least 15 different PDFs you had never completed before within any 7 days (rolling), across at least three different subjects.'),
('anchor', 78, 'The Anchor', 'Competitive', 'permanent', 'exceptional', false, true, '/accolades/anchor.webp',
 'Storms came. You held.',
 'Be in the top 5 of the semester leaderboard in four weekly snapshots in a row (taken every Monday at midnight, India time). Dropping out of the top 5 in any week starts the count again. Snapshots begin from the day this accolade was introduced.'),
('strategist', 79, 'The Strategist', 'Competitive', 'permanent', 'exceptional', false, true, '/accolades/strategist.webp',
 'Rank and range, both mastered.',
 'In the same semester, finish in the top 5 of the final standings and complete at least 80% of all that semester''s PDFs (all subjects counted together). Awarded when the semester is finalized. Semesters finalized from the day this accolade was introduced.')
on conflict (id) do nothing;

insert into public.accolade_tag_links (accolade_id, tag_id)
select v.accolade_id, v.tag_id from (values
  ('vanguard', 'tier-legendary'), ('vanguard', 'first-come'), ('vanguard', 'time-limited'), ('vanguard', 'competitive'),
  ('challenger', 'tier-epic'), ('challenger', 'competitive'), ('challenger', 'streak'),
  ('pace-setter', 'tier-rare'), ('pace-setter', 'streak'),
  ('benchmark-breaker', 'tier-legendary'), ('benchmark-breaker', 'milestone'), ('benchmark-breaker', 'event-based'),
  ('triple-crown', 'tier-legendary'), ('triple-crown', 'mastery'),
  ('full-spectrum-70', 'tier-legendary'), ('full-spectrum-70', 'mastery'),
  ('clutch', 'tier-epic'), ('clutch', 'time-limited'), ('clutch', 'event-based'),
  ('marathoner', 'tier-epic'), ('marathoner', 'streak'), ('marathoner', 'milestone'),
  ('anchor', 'tier-legendary'), ('anchor', 'competitive'), ('anchor', 'streak'),
  ('strategist', 'tier-mythical'), ('strategist', 'competitive'), ('strategist', 'event-based'), ('strategist', 'mastery')
) as v(accolade_id, tag_id)
join public.accolades a on a.id = v.accolade_id and a.tags_seeded_at is null
on conflict do nothing;
update public.accolades set tags_seeded_at = now()
where tags_seeded_at is null and id in ('vanguard','challenger','pace-setter','benchmark-breaker','triple-crown',
  'full-spectrum-70','clutch','marathoner','anchor','strategist');

-- Done. You should see "Success. No rows returned".
