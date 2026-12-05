-- =====================================================================
-- Hitesh's Portal: accolades part 8 (ten new accolades)
-- Run once in the Supabase SQL Editor (after accolades-7.sql), AFTER the new website version is live.
-- Safe to run again. Nothing is deleted or reset: students, awards, award history, leaderboards,
-- semesters, standings and cards stay exactly as they are.
--
--   1. One server-only record: who took each subject to 100% first (The Final Blow).
--   2. The ten new accolades, switched on. The website checks them on its next pass, from the
--      completion history the portal already keeps (nothing is made up).
--   3. The Final Blow's rule stays private: only a student who earned it can read it.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. RECORDS (server code only: no signed-in user can read or write this)
-- ---------------------------------------------------------------------

-- Marks an accolade whose rule only its own holders may read (used in part 3 below).
alter table public.accolades add column if not exists rule_private boolean not null default false;

-- The Final Blow: one student per subject. The primary key makes a second winner impossible.
create table if not exists public.final_blow_claims (
  subject_id  uuid primary key references public.subjects(id) on delete cascade,
  student_id  uuid references public.profiles(id) on delete set null,
  achieved_at timestamptz not null,
  created_at  timestamptz not null default now()
);
create index if not exists final_blow_claims_student_idx on public.final_blow_claims (student_id);

revoke all on public.final_blow_claims from anon, authenticated;
grant all on public.final_blow_claims to service_role;
alter table public.final_blow_claims enable row level security; -- no policies: server code only

-- ---------------------------------------------------------------------
-- 2. THE TEN NEW ACCOLADES
-- ---------------------------------------------------------------------
insert into public.accolades (id, sort_order, name, category, kind, rarity, manual_only, is_enabled, artwork, description, criteria) values
('momentum-shift', 80, 'Momentum Shift', 'Consistency', 'permanent', 'exceptional', false, true, '/accolades/momentum-shift.webp',
 'Something changed. Everyone noticed.',
 'In any 7 days in a row, complete at least 6 PDFs you had never completed before, and at least twice as many as in the 7 days just before. You need to have been completing PDFs on the portal for at least 14 days.'),
('dawn-patrol', 81, 'Dawn Patrol', 'Consistency', 'permanent', 'exceptional', false, true, '/accolades/dawn-patrol.webp',
 'First light, first in.',
 'Complete PDFs you had never completed before between 5:00 and 8:00 in the morning (India time) on 5 different days. One PDF per day is enough; five different PDFs in all.'),
('midnight-oil', 82, 'Midnight Oil', 'Consistency', 'permanent', 'exceptional', false, true, '/accolades/midnight-oil.webp',
 'The world slept. You studied.',
 'Complete 5 PDFs you had never completed before between 10:00 at night and 5:00 in the morning (India time), spread over at least 3 different nights.'),
('the-bridge', 83, 'The Bridge', 'Special', 'permanent', 'exceptional', false, true, '/accolades/the-bridge.webp',
 'Five subjects, one span.',
 'Complete PDFs you had never completed before in 5 different subjects within any 24 hours.'),
('timekeeper', 84, 'The Timekeeper', 'Consistency', 'permanent', 'exceptional', false, true, '/accolades/timekeeper.webp',
 'Week after week, right on time.',
 'Complete at least one PDF you had never completed before in each of 4 calendar weeks in a row (Monday to Sunday, India time), all while the same semester is running.'),
('the-return', 85, 'The Return', 'Special', 'permanent', 'exceptional', false, true, '/accolades/the-return.webp',
 'Gone, but never finished.',
 'After at least 21 days in a row without completing anything, come back and complete 10 PDFs you had never completed before within 7 days of your first completion back.'),
('equalizer', 86, 'The Equalizer', 'Special', 'permanent', 'exceptional', false, true, '/accolades/equalizer.webp',
 'No weak side.',
 'At the same moment, have at least 50% completion in every subject of your semester that has PDFs, with your highest and lowest subject no more than 10 percentage points apart. At least 2 subjects.'),
('unbroken-chain', 87, 'The Unbroken Chain', 'Consistency', 'permanent', 'exceptional', false, true, '/accolades/unbroken-chain.webp',
 'Seven links. Not one missing.',
 'Complete at least one PDF you had never completed before on 7 calendar days in a row (India time). Question papers and study materials both count. Once earned, it is yours to keep.'),
('final-blow', 88, 'The Final Blow', 'Special', 'permanent', 'exceptional', false, true, '/accolades/final-blow.webp',
 'You finished it. First.',
 'Be the first student whose own completion took a subject to 100%, with a PDF you had never completed before. Only one student can ever hold it for each subject.'),
('sovereign', 89, 'The Sovereign', 'Competitive', 'permanent', 'exceptional', false, true, '/accolades/sovereign.webp',
 'Crowned by rank and by record.',
 'Finish first in a semester''s final standings, and earn at least 10 different permanent accolades while that same semester is running. Awarded when the semester is finalized.')
on conflict (id) do nothing;

insert into public.accolade_tag_links (accolade_id, tag_id)
select v.accolade_id, v.tag_id from (values
  ('momentum-shift', 'tier-epic'), ('momentum-shift', 'streak'), ('momentum-shift', 'milestone'),
  ('dawn-patrol', 'tier-rare'), ('dawn-patrol', 'time-limited'),
  ('midnight-oil', 'tier-epic'), ('midnight-oil', 'time-limited'),
  ('the-bridge', 'tier-legendary'), ('the-bridge', 'mastery'), ('the-bridge', 'time-limited'),
  ('timekeeper', 'tier-legendary'), ('timekeeper', 'streak'),
  ('the-return', 'tier-epic'), ('the-return', 'event-based'), ('the-return', 'milestone'),
  ('equalizer', 'tier-legendary'), ('equalizer', 'mastery'),
  ('unbroken-chain', 'tier-epic'), ('unbroken-chain', 'streak'),
  ('final-blow', 'secret'), ('final-blow', 'first-come'), ('final-blow', 'mastery'),
  ('sovereign', 'tier-mythical'), ('sovereign', 'competitive'), ('sovereign', 'event-based'), ('sovereign', 'milestone')
) as v(accolade_id, tag_id)
join public.accolades a on a.id = v.accolade_id and a.tags_seeded_at is null
join public.accolade_tags t on t.id = v.tag_id
on conflict do nothing;
update public.accolades set tags_seeded_at = now()
where tags_seeded_at is null and id in ('momentum-shift','dawn-patrol','midnight-oil','the-bridge','timekeeper',
  'the-return','equalizer','unbroken-chain','final-blow','sovereign');

-- ---------------------------------------------------------------------
-- 3. PRIVATE RULE (The Final Blow)
--    Hidden accolades already stay off a student's page until earned. For this one the rule
--    itself stays private as well: its definition is readable only by a student who has earned
--    it (and Hitesh). Other students never receive its description or rule.
-- ---------------------------------------------------------------------
update public.accolades set rule_private = true, updated_at = now() where id = 'final-blow';

-- Same rule as before (accolades-6.sql), plus: a private rule is readable only by its own holders.
drop policy if exists "accolades: members read" on public.accolades;
create policy "accolades: members read" on public.accolades
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      is_enabled and (select public.is_active_student())
      and (not (secret or hidden) or exists (select 1 from public.student_accolades sa where sa.accolade_id = accolades.id))
      and (not veiled or exists (
        select 1 from public.student_accolades sa where sa.accolade_id = accolades.id and sa.student_id = (select auth.uid())))
      and (not rule_private or exists (
        select 1 from public.student_accolades sa where sa.accolade_id = accolades.id and sa.student_id = (select auth.uid())))
    )
  );

-- Done. You should see "Success. No rows returned".
