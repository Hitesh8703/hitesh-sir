-- =====================================================================
-- Hitesh's Portal: accolades part 6 (the expansion)
-- Run once in the Supabase SQL Editor (after registration-1.sql).
-- Safe to run again. Nothing is deleted or reset: students, awards, award history,
-- leaderboards, semesters and cards stay exactly as they are.
--
--   1. Server-only records that did not exist before: leaderboard history per semester,
--      reigns at number 1, page visits, and the one winner per new subject.
--   2. Protection so that a private accolade can be read only by the student who earned it.
--   3. Fourteen new accolades, switched OFF. They are switched on after the new version
--      of the website is live.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. RECORDS (server code only: no signed-in user can read or write these)
-- ---------------------------------------------------------------------

-- When recording began. Written by the website itself the first time it runs with this file.
create table if not exists public.accolade_tracking (
  id          integer primary key default 1 check (id = 1),
  started_at  timestamptz not null default now()
);

create table if not exists public.accolade_signals (
  id          bigint generated always as identity primary key,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  k           text not null check (char_length(k) between 1 and 4),
  o           text not null default '' check (char_length(o) <= 40),
  at          timestamptz not null default now()
);
create index if not exists accolade_signals_student_idx on public.accolade_signals (student_id, at);
create index if not exists accolade_signals_at_idx on public.accolade_signals (at);

-- One row per student and semester: the last recorded position, and what has been seen so far.
create table if not exists public.accolade_term_state (
  term_id          uuid not null references public.academic_terms(id) on delete cascade,
  student_id       uuid not null references public.profiles(id) on delete cascade,
  rank             integer,
  viewed           integer not null default 0,
  completed        integer not null default 0,
  saw_rankings_at  timestamptz,
  outside_at       timestamptz,   -- first recorded outside the top 3
  bottom_at        timestamptz,   -- first recorded in the bottom quarter
  updated_at       timestamptz not null default now(),
  primary key (term_id, student_id)
);
create index if not exists accolade_term_state_student_idx on public.accolade_term_state (student_id);

-- Every recorded change of position.
create table if not exists public.accolade_rank_events (
  id          bigint generated always as identity primary key,
  term_id     uuid not null references public.academic_terms(id) on delete cascade,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  from_rank   integer,
  to_rank     integer not null,
  of_total    integer not null,
  at          timestamptz not null default now()
);
create index if not exists accolade_rank_events_student_idx on public.accolade_rank_events (student_id, id);
create index if not exists accolade_rank_events_term_idx on public.accolade_rank_events (term_id, id);

-- Continuous time at number 1. Only one open reign per semester can ever exist.
create table if not exists public.accolade_reigns (
  id          bigint generated always as identity primary key,
  term_id     uuid not null references public.academic_terms(id) on delete cascade,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  since       timestamptz not null default now(),
  until       timestamptz,
  usurped     boolean not null default false,
  check (until is null or until >= since)
);
create unique index if not exists accolade_reigns_open_idx on public.accolade_reigns (term_id) where until is null;
create index if not exists accolade_reigns_student_idx on public.accolade_reigns (student_id);

-- The first student to finish a new subject. The primary key allows one winner per subject.
create table if not exists public.first_blood_claims (
  subject_id  uuid primary key references public.subjects(id) on delete cascade,
  student_id  uuid references public.profiles(id) on delete set null,
  achieved_at timestamptz not null,
  created_at  timestamptz not null default now()
);
create index if not exists first_blood_claims_student_idx on public.first_blood_claims (student_id);

-- Private accolades: the rule is stored only encrypted (the key is not in the database).
create table if not exists public.accolade_veiled (
  accolade_id  text primary key references public.accolades(id) on delete cascade,
  rule_cipher  text not null,
  art          text not null,
  created_at   timestamptz not null default now()
);

alter table public.accolades add column if not exists veiled boolean not null default false;

do $$
declare
  t text;
begin
  foreach t in array array['accolade_tracking', 'accolade_signals', 'accolade_term_state', 'accolade_rank_events',
                           'accolade_reigns', 'first_blood_claims', 'accolade_veiled'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t); -- no policies: server code only
  end loop;
end;
$$;

-- Replaces one semester's open reign in a single step (nothing changes if it already moved on).
create or replace function public.change_reign(p_term uuid, p_old uuid, p_new uuid, p_usurped boolean)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  cur_id bigint;
  cur_student uuid;
begin
  perform pg_advisory_xact_lock(884206);
  select r.id, r.student_id into cur_id, cur_student
  from public.accolade_reigns r where r.term_id = p_term and r.until is null for update;
  if cur_student is distinct from p_old or p_new is not distinct from p_old then return false; end if;
  if cur_id is not null then
    update public.accolade_reigns set until = greatest(now(), since) where id = cur_id;
  end if;
  if p_new is not null then
    insert into public.accolade_reigns (term_id, student_id, usurped) values (p_term, p_new, coalesce(p_usurped, false));
  end if;
  return true;
end;
$$;
revoke all on function public.change_reign(uuid, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.change_reign(uuid, uuid, uuid, boolean) to service_role;

-- A visit to the rankings page during a semester (the first one is kept).
create or replace function public.note_rankings_visit(p_student uuid)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.accolade_term_state as s (term_id, student_id, saw_rankings_at)
  select t.id, p_student, now() from public.academic_terms t where t.is_current and t.finalized_at is null
  on conflict (term_id, student_id) do update
    set saw_rankings_at = coalesce(s.saw_rankings_at, excluded.saw_rankings_at);
$$;
revoke all on function public.note_rankings_visit(uuid) from public, anon, authenticated;
grant execute on function public.note_rankings_visit(uuid) to service_role;

-- ---------------------------------------------------------------------
-- 2. PRIVATE ACCOLADES: readable only by the student who earned them, and by Hitesh
-- ---------------------------------------------------------------------
create or replace function public.accolade_is_veiled(p_accolade text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select a.veiled from public.accolades a where a.id = p_accolade), false);
$$;
revoke all on function public.accolade_is_veiled(text) from public, anon;
grant execute on function public.accolade_is_veiled(text) to authenticated, service_role;

drop policy if exists "student accolades: members read" on public.student_accolades;
create policy "student accolades: members read" on public.student_accolades
  for select to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_active_student())
        and (student_id = (select auth.uid()) or not public.accolade_is_veiled(accolade_id)))
  );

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
    )
  );

drop policy if exists "rarity: members read" on public.accolade_rarity;
create policy "rarity: members read" on public.accolade_rarity
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.is_active_student())
      and exists (
        select 1 from public.accolades a
        where a.id = accolade_rarity.accolade_id and a.is_enabled
          and (not a.hidden or exists (select 1 from public.student_accolades sa where sa.accolade_id = a.id))
          and (not a.veiled or exists (
            select 1 from public.student_accolades sa where sa.accolade_id = a.id and sa.student_id = (select auth.uid())))
      )
    )
  );

-- ---------------------------------------------------------------------
-- 3. TAGS for the intended tier (rarity itself stays calculated from real ownership)
-- ---------------------------------------------------------------------
insert into public.accolade_tags (id, label, description, builtin, sort_order) values
  ('tier-mythical',  'Mythical Tier',  'Designed as a Mythical challenge. Rarity is still calculated from who holds it.', true, 20),
  ('tier-legendary', 'Legendary Tier', 'Designed as a Legendary challenge. Rarity is still calculated from who holds it.', true, 21),
  ('tier-epic',      'Epic Tier',      'Designed as an Epic challenge. Rarity is still calculated from who holds it.', true, 22),
  ('tier-unusual',   'Unusual Tier',   'An unusual one. Rarity is still calculated from who holds it.', true, 23)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 4. THE FOURTEEN NEW ACCOLADES (switched off until the new website version is live)
-- ---------------------------------------------------------------------
insert into public.accolades (id, sort_order, name, category, kind, rarity, manual_only, is_enabled, artwork, description, criteria) values
('silent-king', 50, 'Silent King', 'Competitive', 'permanent', 'exceptional', false, false, '/accolades/silent-king.webp',
 'Never looked at the throne. Took it anyway.',
 'Climb from outside the top 3 into the top 3 of the semester leaderboard without opening the Rankings page during that semester. Visits are counted from the day this accolade was introduced.'),
('resurrection', 51, 'Resurrection', 'Competitive', 'permanent', 'exceptional', false, false, '/accolades/resurrection.webp',
 'From the ashes to the podium.',
 'Be recorded in the bottom quarter of the semester leaderboard, then reach the top 3 in the same semester.'),
('usurper', 52, 'Usurper', 'Competitive', 'permanent', 'exceptional', false, false, '/accolades/usurper.webp',
 'Ended a long reign.',
 'Take first place, through your own activity, from a student who had held it for at least 7 consecutive days.'),
('untouchable', 53, 'Untouchable', 'Competitive', 'permanent', 'exceptional', false, false, '/accolades/untouchable.webp',
 'One semester. One name at the top.',
 'Hold first place for an entire semester, from the first activity to the final standings. Awarded when the semester closes.'),
('deja-vu', 54, 'Déjà Vu', 'Competitive', 'permanent', 'exceptional', false, false, '/accolades/deja-vu.webp',
 'Haven''t we seen this before?',
 'Finish first in the final standings of two semesters in a row.'),
('last-man-standing', 55, 'Last Man Standing', 'Consistency', 'permanent', 'exceptional', false, false, '/accolades/last-man-standing.webp',
 'Everyone else stopped. You did not.',
 'For 14 full days in a row within one semester, complete at least one new PDF every day while no other student completes any.'),
('against-the-clock', 56, 'Against the Clock', 'Special', 'permanent', 'exceptional', false, false, '/accolades/against-the-clock.webp',
 'Everything, in the final day.',
 'Complete every PDF of a subject, all of them for the first time within the last 24 hours before that subject''s mastery deadline.'),
('observer', 57, 'Observer', 'Exploration', 'dynamic', 'exceptional', false, false, '/accolades/observer.webp',
 'Sees everything. Touches nothing.',
 'View every available PDF in one of your semester''s subjects while having none of them marked as completed. Held only while that remains true.'),
('grand-completionist', 58, 'The Grand Completionist', 'Special', 'permanent', 'exceptional', false, false, '/accolades/grand-completionist.webp',
 'Every paper. Every subject.',
 'Complete every available PDF, question papers and study materials, across all subjects on the portal.'),
('perfect-record', 59, 'Perfect Record', 'Consistency', 'dynamic', 'exceptional', false, false, '/accolades/perfect-record.webp',
 'Nothing opened, nothing left behind.',
 'Have every PDF you have ever viewed marked as completed. Held only while that remains true.'),
('anomaly', 60, 'Anomaly', 'Special', 'permanent', 'exceptional', false, false, '/accolades/anomaly.webp',
 'That should not have been possible.',
 'Complete at least 80% of a subject''s available PDFs within any 24 hours. The subject must have at least 5 PDFs.'),
('specialist', 61, 'Specialist', 'Special', 'permanent', 'exceptional', false, false, '/accolades/specialist.webp',
 'One subject, mastered above all others.',
 'Complete 100% of one subject while having completed less than 50% of your other subjects combined.'),
('grand-collector', 62, 'The Grand Collector', 'Special', 'permanent', 'exceptional', false, false, '/accolades/grand-collector.webp',
 'The whole collection.',
 'Earn every permanent, non-secret accolade available to you in your semester. Accolades given only after a semester closes, and the one for new subjects when there are none, are not required.'),
('first-blood', 63, 'First Blood', 'Competitive', 'permanent', 'exceptional', false, false, '/accolades/first-blood.webp',
 'First through the gate.',
 'Be the first student to complete 100% of a completely new subject, once it has at least 3 PDFs. Only one student per subject can ever earn this.')
on conflict (id) do nothing;

insert into public.accolade_tag_links (accolade_id, tag_id)
select v.accolade_id, v.tag_id from (values
  ('silent-king', 'tier-legendary'), ('silent-king', 'competitive'),
  ('resurrection', 'tier-epic'), ('resurrection', 'competitive'),
  ('usurper', 'tier-legendary'), ('usurper', 'competitive'),
  ('untouchable', 'tier-legendary'), ('untouchable', 'competitive'), ('untouchable', 'event-based'),
  ('deja-vu', 'tier-legendary'), ('deja-vu', 'competitive'), ('deja-vu', 'event-based'),
  ('last-man-standing', 'tier-epic'), ('last-man-standing', 'streak'), ('last-man-standing', 'competitive'),
  ('against-the-clock', 'tier-epic'), ('against-the-clock', 'time-limited'), ('against-the-clock', 'mastery'),
  ('observer', 'tier-unusual'),
  ('grand-completionist', 'tier-legendary'), ('grand-completionist', 'mastery'), ('grand-completionist', 'milestone'),
  ('perfect-record', 'tier-epic'),
  ('anomaly', 'tier-mythical'), ('anomaly', 'time-limited'),
  ('specialist', 'tier-epic'), ('specialist', 'mastery'),
  ('grand-collector', 'tier-legendary'), ('grand-collector', 'milestone'),
  ('first-blood', 'tier-epic'), ('first-blood', 'first-come'), ('first-blood', 'competitive')
) as v(accolade_id, tag_id)
join public.accolades a on a.id = v.accolade_id and a.tags_seeded_at is null
on conflict do nothing;
update public.accolades set tags_seeded_at = now()
where tags_seeded_at is null and id in ('silent-king','resurrection','usurper','untouchable','deja-vu','last-man-standing','against-the-clock',
  'observer','grand-completionist','perfect-record','anomaly','specialist','grand-collector','first-blood');

-- Done. You should see "Success. No rows returned".
