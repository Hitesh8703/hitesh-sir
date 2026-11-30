-- =====================================================================
-- HITESH SIR — STUDENT IDENTITY CARDS
-- Run ONCE in Supabase → SQL Editor (after the accolades files). Safe to run again.
-- Adds three tables. Nothing existing (accounts, progress, accolades,
-- leaderboard) is changed or reset.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Card classes and their thresholds (edit here or in admin later)
-- ---------------------------------------------------------------------
create table if not exists public.card_classes (
  class         text primary key check (class in ('bronze', 'silver', 'gold', 'diamond', 'mythic')),
  min_distinct  integer not null check (min_distinct >= 0),
  sort_order    integer not null unique
);
insert into public.card_classes (class, min_distinct, sort_order) values
  ('bronze', 0, 1), ('silver', 4, 2), ('gold', 10, 3), ('diamond', 15, 4), ('mythic', 20, 5)
on conflict (class) do nothing;

-- ---------------------------------------------------------------------
-- 2. One permanent card per student
-- ---------------------------------------------------------------------
create sequence if not exists public.card_serial_seq;

create table if not exists public.student_cards (
  student_id         uuid primary key references public.profiles(id) on delete cascade,
  serial_no          integer not null unique default nextval('public.card_serial_seq'),
  card_class         text not null default 'bronze' references public.card_classes(class),
  strong_subject_id  uuid references public.subjects(id) on delete set null,
  class_since        timestamptz not null default now(),
  seen_class         text,                 -- last class the student has seen revealed
  created_at         timestamptz not null default now()
);

-- Upgrade history: one row per class reached, never twice.
create table if not exists public.card_evolutions (
  id              bigint generated always as identity primary key,
  student_id      uuid not null references public.profiles(id) on delete cascade,
  from_class      text,
  to_class        text not null references public.card_classes(class),
  distinct_count  integer not null,
  via             text not null check (via in ('automatic', 'backfill')),
  created_at      timestamptz not null default now(),
  unique (student_id, to_class)
);

-- ---------------------------------------------------------------------
-- 3. Backfill for existing students
--    Serial numbers follow the order students joined. Class = highest class whose
--    threshold the student's distinct accolade types EVER earned reach.
-- ---------------------------------------------------------------------
with ranked as (
  select p.id, row_number() over (order by p.created_at, p.id) as rn
  from public.profiles p
  where p.role = 'student'
    and not exists (select 1 from public.student_cards c where c.student_id = p.id)
),
base as (select coalesce(max(serial_no), 0) as m from public.student_cards)
insert into public.student_cards (student_id, serial_no, card_class, seen_class)
select r.id, base.m + r.rn, 'bronze', 'bronze' from ranked r, base;

select setval('public.card_serial_seq', greatest((select coalesce(max(serial_no), 0) from public.student_cards), 1));

with counts as (
  select c.student_id, count(distinct sa.accolade_id)::int as n
  from public.student_cards c
  left join public.student_accolades sa on sa.student_id = c.student_id
  group by c.student_id
),
target as (
  select co.student_id, co.n,
         (select k.class from public.card_classes k where k.min_distinct <= co.n order by k.sort_order desc limit 1) as cls
  from counts co
)
update public.student_cards c
set card_class = t.cls, seen_class = t.cls
from target t
where c.student_id = t.student_id
  and (select sort_order from public.card_classes where class = t.cls)
      > (select sort_order from public.card_classes where class = c.card_class);

-- Evolution history for every class each student has reached (marked as backfill).
insert into public.card_evolutions (student_id, from_class, to_class, distinct_count, via)
select c.student_id, null, k.class,
       (select count(distinct sa.accolade_id)::int from public.student_accolades sa where sa.student_id = c.student_id),
       'backfill'
from public.student_cards c
join public.card_classes k
  on k.sort_order <= (select sort_order from public.card_classes where class = c.card_class)
on conflict (student_id, to_class) do nothing;

-- ---------------------------------------------------------------------
-- 4. Permissions: everyone signed in may READ cards (they are public within the
--    portal); only the website's server code writes them.
-- ---------------------------------------------------------------------
revoke all on public.card_classes, public.student_cards, public.card_evolutions from anon, authenticated;
grant select on public.card_classes, public.student_cards, public.card_evolutions to authenticated;
grant all on public.card_classes, public.student_cards, public.card_evolutions to service_role;
grant usage, select on sequence public.card_serial_seq to service_role;
alter table public.card_classes enable row level security;
alter table public.student_cards enable row level security;
alter table public.card_evolutions enable row level security;

drop policy if exists "card classes: members read" on public.card_classes;
create policy "card classes: members read" on public.card_classes
  for select to authenticated using ((select public.is_admin()) or (select public.is_active_student()));
drop policy if exists "cards: members read" on public.student_cards;
create policy "cards: members read" on public.student_cards
  for select to authenticated using ((select public.is_admin()) or (select public.is_active_student()));
drop policy if exists "evolutions: members read" on public.card_evolutions;
create policy "evolutions: members read" on public.card_evolutions
  for select to authenticated using ((select public.is_admin()) or (select public.is_active_student()));

-- Done. You should see "Success. No rows returned" (or the setval result).
