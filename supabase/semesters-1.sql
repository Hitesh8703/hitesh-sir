-- =====================================================================
-- Hitesh Sir portal: semester leaderboards + historical leaderboard
-- Run once in the Supabase SQL Editor (after accolades-5.sql). Safe to run again.
-- Only ADDS things. Students, progress, accolades, cards and serials are not changed.
-- =====================================================================

-- 1. Semester dates and state (Asia/Kolkata dates are stored as exact moments).
alter table public.academic_terms add column if not exists description  text not null default '';
alter table public.academic_terms add column if not exists starts_at    timestamptz;  -- planned start (null for the first semester: since the portal opened)
alter table public.academic_terms add column if not exists ends_at      timestamptz;  -- optional end (exclusive)
alter table public.academic_terms add column if not exists begun_at     timestamptz;  -- when it really became active
alter table public.academic_terms add column if not exists finalized_at timestamptz;  -- when its standings were frozen

update public.academic_terms set begun_at = created_at where is_current and begun_at is null;

-- 2. Who takes part in each semester (kept for good once the semester has begun).
create table if not exists public.term_enrollments (
  term_id      uuid not null references public.academic_terms(id) on delete cascade,
  student_id   uuid not null references public.profiles(id) on delete cascade,
  enrolled_at  timestamptz not null default now(),
  primary key (term_id, student_id)
);
create index if not exists term_enrollments_student_idx on public.term_enrollments (student_id);

insert into public.term_enrollments (term_id, student_id)
select coalesce(p.term_id, t.id), p.id
from public.profiles p left join public.academic_terms t on t.is_current
where p.role = 'student' and coalesce(p.term_id, t.id) is not null
on conflict do nothing;

-- 3. What each student did in each semester (one row per semester + student + PDF).
create table if not exists public.term_activity (
  term_id        uuid not null references public.academic_terms(id) on delete cascade,
  student_id     uuid not null references public.profiles(id) on delete cascade,
  paper_id       uuid not null,     -- no foreign key: a finished semester survives PDF deletion
  subject_id     uuid not null,
  status         text not null check (status in ('in_progress', 'completed')),
  viewed_at      timestamptz not null,
  completed_at   timestamptz,
  last_activity  timestamptz not null,
  primary key (term_id, student_id, paper_id)
);
create index if not exists term_activity_student_paper_idx on public.term_activity (student_id, paper_id);

-- 4. Final standings of finished semesters.
create table if not exists public.term_standings (
  term_id        uuid not null references public.academic_terms(id) on delete cascade,
  rank           integer not null,
  student_id     uuid references public.profiles(id) on delete set null,
  student_name   text not null,
  viewed         integer not null,
  completed      integer not null,
  last_activity  timestamptz,
  created_at     timestamptz not null default now(),
  primary key (term_id, rank)
);

-- 5. A content-free "something changed" signal so open leaderboards refresh themselves.
create table if not exists public.leaderboard_pulse (
  id integer primary key default 1 check (id = 1),
  at timestamptz not null default now()
);
insert into public.leaderboard_pulse (id) values (1) on conflict do nothing;

-- ---------------------------------------------------------------------
-- 6. FUNCTIONS
-- ---------------------------------------------------------------------

-- Freezes a semester's standings (same formula as the leaderboard: completed, viewed,
-- earliest to get there, name). Does nothing if already frozen.
create or replace function public.finalize_semester(p_term uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(884201);
  if not exists (select 1 from public.academic_terms where id = p_term and begun_at is not null and finalized_at is null) then
    return;
  end if;
  insert into public.term_standings (term_id, rank, student_id, student_name, viewed, completed, last_activity)
  select p_term,
         row_number() over (order by s.completed desc, s.viewed desc, s.last_activity asc nulls last, s.name collate "en-x-icu", s.id),
         s.id, s.name, s.viewed, s.completed, s.last_activity
  from (
    select p.id, coalesce(nullif(p.full_name, ''), 'Student') as name,
           count(a.paper_id)::int as viewed,
           (count(a.paper_id) filter (where a.status = 'completed'))::int as completed,
           max(a.last_activity) as last_activity
    from public.term_enrollments e
    join public.profiles p on p.id = e.student_id and p.role = 'student' and p.status = 'active'
    left join public.term_activity a on a.term_id = p_term and a.student_id = p.id
      and (exists (select 1 from public.term_subjects ts where ts.term_id = p_term and ts.subject_id = a.subject_id)
           or not exists (select 1 from public.term_subjects ts where ts.subject_id = a.subject_id))
    where e.term_id = p_term
    group by p.id, p.full_name
  ) s
  on conflict do nothing;
  update public.academic_terms set finalized_at = now() where id = p_term;
  update public.leaderboard_pulse set at = clock_timestamp() where id = 1;
end;
$$;

-- Makes a semester the active one: freezes the previous one, enrols the cohort, and moves
-- those students' profiles to it. A finished semester can never be reopened.
create or replace function public.activate_semester(p_term uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  old_id uuid;
begin
  perform pg_advisory_xact_lock(884201);
  if not exists (select 1 from public.academic_terms where id = p_term and closed_at is null and finalized_at is null and not is_current) then
    return false;
  end if;
  select id into old_id from public.academic_terms where is_current limit 1;
  if old_id is null then
    select id into old_id from public.academic_terms where begun_at is not null and id <> p_term order by begun_at desc limit 1;
  end if;

  -- No cohort chosen: everyone in the outgoing semester continues.
  if old_id is not null and not exists (select 1 from public.term_enrollments where term_id = p_term) then
    insert into public.term_enrollments (term_id, student_id)
    select p_term, e.student_id from public.term_enrollments e
    join public.profiles p on p.id = e.student_id and p.status = 'active'
    where e.term_id = old_id on conflict do nothing;
  end if;
  -- Students set to "current semester" follow along.
  insert into public.term_enrollments (term_id, student_id)
  select p_term, p.id from public.profiles p
  where p.role = 'student' and p.status = 'active' and p.term_id is null on conflict do nothing;

  if old_id is not null then perform public.finalize_semester(old_id); end if;
  update public.academic_terms set is_current = false where is_current;
  update public.academic_terms
  set is_current = true, begun_at = now(),
      starts_at = case when starts_at is null or starts_at > now() then now() else starts_at end
  where id = p_term;
  update public.profiles p set term_id = p_term
  from public.term_enrollments e
  where e.term_id = p_term and e.student_id = p.id and p.role = 'student' and p.term_id is distinct from p_term;
  update public.leaderboard_pulse set at = clock_timestamp() where id = 1;
  return true;
end;
$$;

-- Starts any semester whose start date has arrived (called by pages and by every activity).
create or replace function public.apply_due_semesters()
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  t record;
  changed boolean := false;
begin
  for t in
    select id from public.academic_terms
    where starts_at <= now() and begun_at is null and closed_at is null and finalized_at is null
    order by starts_at
  loop
    changed := public.activate_semester(t.id) or changed;
  end loop;
  return changed;
end;
$$;

-- The semester running at this moment (none during a break between semesters).
create or replace function public.running_semester()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.academic_terms
  where is_current and closed_at is null and finalized_at is null and (ends_at is null or ends_at > now())
  limit 1;
$$;

-- Records progress in the running semester. Earlier semesters are never touched, and work
-- already credited to an earlier semester is never credited again.
create or replace function public.term_activity_on_progress()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  t uuid;
  subj uuid;
  seen_before boolean;
begin
  perform public.apply_due_semesters();
  t := public.running_semester();
  if t is not null then
    select subject_id into subj from public.papers where id = new.paper_id;
    if subj is not null then
      if not exists (select 1 from public.term_activity a where a.student_id = new.student_id and a.paper_id = new.paper_id
                     and a.term_id <> t and a.status = 'completed') then
        seen_before := exists (select 1 from public.term_activity a where a.student_id = new.student_id and a.paper_id = new.paper_id and a.term_id <> t);
        if new.status = 'completed' or not seen_before then
          insert into public.term_activity as ta (term_id, student_id, paper_id, subject_id, status, viewed_at, completed_at, last_activity)
          values (t, new.student_id, new.paper_id, subj, new.status,
                  case when tg_op = 'INSERT' then new.first_viewed_at else new.updated_at end, new.completed_at, new.updated_at)
          on conflict (term_id, student_id, paper_id) do update
            set status = excluded.status, completed_at = excluded.completed_at, last_activity = excluded.last_activity;
        else
          -- Undone, and only viewed in an earlier semester: nothing left to credit here.
          delete from public.term_activity where term_id = t and student_id = new.student_id and paper_id = new.paper_id;
        end if;
      end if;
    end if;
  end if;
  update public.leaderboard_pulse set at = clock_timestamp() where id = 1;
  return null;
end;
$$;
drop trigger if exists term_activity_on_progress on public.paper_progress;
create trigger term_activity_on_progress
  after insert or update on public.paper_progress
  for each row execute function public.term_activity_on_progress();

-- A deleted PDF stops counting in unfinished semesters (as it always has); finished ones keep it.
create or replace function public.term_activity_on_paper_delete()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.term_activity a using public.academic_terms t
  where a.paper_id = old.id and t.id = a.term_id and t.finalized_at is null;
  return null;
end;
$$;
drop trigger if exists term_activity_on_paper_delete on public.papers;
create trigger term_activity_on_paper_delete
  after delete on public.papers
  for each row execute function public.term_activity_on_paper_delete();

-- Enrolment follows the student's semester. Leaving a semester that has begun keeps the record.
create or replace function public.enroll_on_profile()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  t uuid;
begin
  if new.role <> 'student' then return null; end if;
  t := coalesce(new.term_id, (select id from public.academic_terms where is_current limit 1));
  if t is not null then
    insert into public.term_enrollments (term_id, student_id)
    select t, new.id where not exists (select 1 from public.academic_terms where id = t and finalized_at is not null)
    on conflict do nothing;
  end if;
  return null;
end;
$$;
drop trigger if exists enroll_on_profile on public.profiles;
create trigger enroll_on_profile
  after insert or update of term_id on public.profiles
  for each row execute function public.enroll_on_profile();

-- ---------------------------------------------------------------------
-- 7. BACKFILL. Only for the single semester that has ever existed, so every recorded
--    activity certainly belongs to it. Original times are copied as they are.
-- ---------------------------------------------------------------------
insert into public.term_activity (term_id, student_id, paper_id, subject_id, status, viewed_at, completed_at, last_activity)
select t.id, pp.student_id, pp.paper_id, p.subject_id, pp.status, pp.first_viewed_at, pp.completed_at, pp.updated_at
from public.paper_progress pp
join public.papers p on p.id = pp.paper_id
join public.academic_terms t on t.is_current
where (select count(*) from public.academic_terms where begun_at is not null) = 1
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 8. RARITY of semester accolades now uses the semester's enrolled students, so a finished
--    semester's accolades keep a meaningful rarity. Same numbers as today.
-- ---------------------------------------------------------------------
create or replace function public.recalc_accolade_rarity(p_accolade text, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  a record;
  cur record;
  h integer;
  e integer;
  r text;
  pct numeric;
begin
  select id, kind, term_id into a from public.accolades where id = p_accolade;
  if not found then return; end if;

  insert into public.accolade_rarity (accolade_id) values (p_accolade) on conflict (accolade_id) do nothing;
  select * into cur from public.accolade_rarity where accolade_id = p_accolade for update;

  if a.term_id is null then
    select count(*) into e from public.profiles p where p.role = 'student' and p.status = 'active';
  else
    select count(*) into e from public.profiles p
    join public.term_enrollments te on te.student_id = p.id and te.term_id = a.term_id
    where p.role = 'student' and p.status = 'active';
  end if;

  if a.kind = 'dynamic' then
    select count(*) into h from public.student_accolades sa
    join public.profiles p on p.id = sa.student_id
    where sa.accolade_id = p_accolade and sa.is_active and p.role = 'student' and p.status = 'active';
  else
    select count(*) into h from public.student_accolades sa
    join public.profiles p on p.id = sa.student_id
    where sa.accolade_id = p_accolade and sa.is_active and p.role = 'student';
  end if;

  r := public.accolade_rarity_for(h, e);
  pct := case when e > 0 then round(h::numeric * 100 / e, 4) else null end;

  if cur.rarity is distinct from r or cur.holders is distinct from h or cur.eligible is distinct from e then
    insert into public.accolade_rarity_history
      (accolade_id, previous_rarity, new_rarity, previous_holders, new_holders, eligible, ownership_pct, reason)
    values (p_accolade, cur.rarity, r, case when cur.rarity is null then null else cur.holders end, h, e, pct,
            coalesce(nullif(p_reason, ''), 'recalculated'));
    update public.accolade_rarity
    set rarity = r, holders = h, eligible = e, ownership_pct = pct, reason = p_reason, updated_at = now()
    where accolade_id = p_accolade;
  end if;
end;
$$;

create or replace function public.rarity_after_enrollment()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  x record;
begin
  for x in select a.id from public.accolades a
           where a.term_id = case when tg_op = 'DELETE' then old.term_id else new.term_id end order by a.id loop
    perform public.recalc_accolade_rarity(x.id, 'semester students changed');
  end loop;
  return null;
end;
$$;
drop trigger if exists rarity_after_enrollment on public.term_enrollments;
create trigger rarity_after_enrollment
  after insert or delete on public.term_enrollments
  for each row execute function public.rarity_after_enrollment();

select public.recalc_all_accolade_rarity('semester students changed');

-- ---------------------------------------------------------------------
-- 9. PERMISSIONS: only trusted server code reads or writes these tables. Members may only
--    hear the content-free pulse.
-- ---------------------------------------------------------------------
revoke all on public.term_enrollments, public.term_activity, public.term_standings, public.leaderboard_pulse from anon, authenticated;
grant all on public.term_enrollments, public.term_activity, public.term_standings, public.leaderboard_pulse to service_role;
grant select on public.leaderboard_pulse to authenticated;
alter table public.term_enrollments  enable row level security;
alter table public.term_activity     enable row level security;
alter table public.term_standings    enable row level security;
alter table public.leaderboard_pulse enable row level security;

drop policy if exists "pulse: members read" on public.leaderboard_pulse;
create policy "pulse: members read" on public.leaderboard_pulse
  for select to authenticated
  using ((select public.is_admin()) or (select public.is_active_student()));

revoke all on function public.finalize_semester(uuid), public.activate_semester(uuid),
  public.apply_due_semesters(), public.running_semester() from public, anon, authenticated;
grant execute on function public.finalize_semester(uuid), public.activate_semester(uuid),
  public.apply_due_semesters(), public.running_semester() to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'leaderboard_pulse') then
    alter publication supabase_realtime add table public.leaderboard_pulse;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 10. SELF-TEST (server code only): plays a whole Semester 3 -> 4 -> 5 change on temporary
--     students, then UNDOES everything. It can never change real data.
-- ---------------------------------------------------------------------
create or replace function public.semester_selftest(p_students uuid[])
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  res jsonb := '[]'::jsonb;
  s1 uuid := p_students[1];
  s2 uuid := p_students[2];
  t3 uuid; t4 uuid; t5 uuid;
  pa uuid; pb uuid; pc uuid; subj uuid;
  before3 jsonb; after3 jsonb; stand3 jsonb;
  n integer; m integer; k integer;
begin
  if exists (select 1 from public.profiles where id = any(p_students) and (status <> 'suspended' or role <> 'student')) then
    raise exception 'temporary students must be suspended students';
  end if;
  select id into t3 from public.academic_terms where is_current;
  select id, subject_id into pa, subj from public.papers order by id limit 1;
  select id into pb from public.papers order by id offset 1 limit 1;
  select id into pc from public.papers order by id offset 2 limit 1;
  update public.profiles set status = 'active', term_id = t3 where id = s1;
  select count(*) into n from public.term_enrollments where term_id = t3 and student_id = s1;
  res := res || jsonb_build_object('test', 'active student is enrolled in the current semester', 'ok', n = 1);

  insert into public.paper_progress (student_id, paper_id, status) values (s1, pa, 'in_progress'), (s1, pb, 'in_progress');
  update public.paper_progress set status = 'completed' where student_id = s1 and paper_id = pa;
  select count(*), count(*) filter (where status = 'completed') into n, m from public.term_activity where term_id = t3 and student_id = s1;
  res := res || jsonb_build_object('test', 'activity recorded in the running semester', 'ok', n = 2 and m = 1, 'got', jsonb_build_array(n, m));
  update public.paper_progress set status = 'in_progress' where student_id = s1 and paper_id = pa;
  select count(*) into m from public.term_activity where term_id = t3 and student_id = s1 and status = 'completed';
  res := res || jsonb_build_object('test', 'undo in the same semester is reflected', 'ok', m = 0);
  update public.paper_progress set status = 'completed' where student_id = s1 and paper_id = pa;

  insert into public.academic_terms (name, starts_at) values ('zz selftest 4', now() + interval '1 day') returning id into t4;
  insert into public.term_subjects (term_id, subject_id) select t4, subject_id from public.term_subjects where term_id = t3;
  perform public.apply_due_semesters();
  select count(*) into n from public.academic_terms where id = t3 and is_current;
  res := res || jsonb_build_object('test', 'future semester does not start early', 'ok', n = 1);
  select count(*) into n from public.academic_terms where begun_at is not null;
  res := res || jsonb_build_object('test', 'historical leaderboard still locked', 'ok', n = 1);

  select jsonb_agg(to_jsonb(a) order by a.student_id, a.paper_id) into before3 from public.term_activity a where term_id = t3;
  update public.academic_terms set starts_at = now() - interval '1 minute' where id = t4;
  -- The very first activity after the start date switches the semester by itself.
  insert into public.paper_progress (student_id, paper_id, status) values (s1, pc, 'in_progress');
  select count(*) into n from public.academic_terms where id = t4 and is_current and begun_at is not null;
  select count(*) into m from public.academic_terms where id = t3 and not is_current and finalized_at is not null;
  res := res || jsonb_build_object('test', 'start date starts the new semester and freezes the old one', 'ok', n = 1 and m = 1);
  select count(*) into n from public.academic_terms where is_current;
  res := res || jsonb_build_object('test', 'exactly one current semester', 'ok', n = 1);
  select count(*) into n from public.academic_terms where begun_at is not null;
  res := res || jsonb_build_object('test', 'historical leaderboard unlocked', 'ok', n = 2);
  select count(*) into n from public.term_activity where term_id = t4;
  res := res || jsonb_build_object('test', 'new semester starts fresh (only the new activity)', 'ok', n = 1, 'got', n);
  select count(*) into n from public.profiles where id = s1 and term_id = t4;
  res := res || jsonb_build_object('test', 'continuing students moved to the new semester', 'ok', n = 1);
  select count(*) into n from public.term_enrollments where term_id = t3 and student_id = s1;
  res := res || jsonb_build_object('test', 'old semester participation kept', 'ok', n = 1);
  select jsonb_agg(to_jsonb(s) order by rank) into stand3 from public.term_standings s where term_id = t3;
  select count(*) into n from public.term_standings where term_id = t3;
  select count(*) into m from public.term_enrollments e join public.profiles p on p.id = e.student_id and p.status = 'active' where e.term_id = t3;
  res := res || jsonb_build_object('test', 'final standings saved for every eligible student', 'ok', n = m and n > 0, 'got', jsonb_build_array(n, m));

  -- Old work re-done in the new semester is never credited twice; completing a previously viewed PDF is.
  update public.paper_progress set status = 'in_progress' where student_id = s1 and paper_id = pa;
  update public.paper_progress set status = 'completed' where student_id = s1 and paper_id = pa;
  select count(*) into n from public.term_activity where term_id = t4 and student_id = s1 and paper_id = pa;
  res := res || jsonb_build_object('test', 'work from the old semester is not credited again', 'ok', n = 0);
  update public.paper_progress set status = 'completed' where student_id = s1 and paper_id = pb;
  select count(*) into n from public.term_activity where term_id = t4 and student_id = s1 and paper_id = pb and status = 'completed';
  res := res || jsonb_build_object('test', 'completing an earlier-viewed PDF counts now', 'ok', n = 1);
  update public.paper_progress set status = 'in_progress' where student_id = s1 and paper_id = pb;
  select count(*) into n from public.term_activity where term_id = t4 and student_id = s1 and paper_id = pb;
  res := res || jsonb_build_object('test', 'undoing it removes the credit', 'ok', n = 0);
  update public.paper_progress set status = 'completed' where student_id = s1 and paper_id = pb;

  select jsonb_agg(to_jsonb(a) order by a.student_id, a.paper_id) into after3 from public.term_activity a where term_id = t3;
  res := res || jsonb_build_object('test', 'semester 4 activity did not change semester 3 records', 'ok', before3 = after3);
  select count(distinct paper_id), count(distinct paper_id) filter (where status = 'completed') into n, m from public.term_activity where student_id = s1;
  res := res || jsonb_build_object('test', 'historical total = both semesters, each PDF once', 'ok', n = 3 and m = 2, 'got', jsonb_build_array(n, m));

  -- A student who joins now is in semester 4 only.
  update public.profiles set term_id = t4, status = 'active' where id = s2;
  select count(*) into n from public.term_enrollments where student_id = s2 and term_id = t4;
  select count(*) into k from public.term_standings where student_id = s2 and term_id = t3;
  res := res || jsonb_build_object('test', 'later joiner takes part in the new semester only', 'ok', n = 1 and k = 0);

  res := res || jsonb_build_object('test', 'finished semester cannot be reopened', 'ok', not public.activate_semester(t3));
  perform public.finalize_semester(t3);
  res := res || jsonb_build_object('test', 'finalizing again changes nothing', 'ok',
    stand3 = (select jsonb_agg(to_jsonb(s) order by rank) from public.term_standings s where term_id = t3));
  delete from public.papers where id = pa;
  select count(*) into n from public.term_activity where term_id = t3 and paper_id = pa;
  delete from public.papers where id = pc;
  select count(*) into m from public.term_activity where term_id = t4 and paper_id = pc;
  res := res || jsonb_build_object('test', 'deleted PDF: finished semester keeps it, running one drops it', 'ok', n > 0 and m = 0);

  -- After the end date nothing is credited until the next semester; another semester needs no code.
  update public.academic_terms set ends_at = now() - interval '1 second' where id = t4;
  select count(*) into n from public.term_activity;
  update public.paper_progress set status = 'in_progress' where student_id = s1 and paper_id = pb;
  select count(*) into m from public.term_activity;
  res := res || jsonb_build_object('test', 'activity after the end date changes nothing', 'ok', n = m);
  insert into public.academic_terms (name) values ('zz selftest 5') returning id into t5;
  perform public.activate_semester(t5); -- separate statement, so the checks below see its result
  res := res || jsonb_build_object('test', 'a further semester works without code changes', 'ok',
    exists (select 1 from public.academic_terms where id = t5 and is_current)
    and exists (select 1 from public.term_standings where term_id = t4));

  raise exception 'SEMESTER_SELFTEST %', res::text;
end;
$$;
revoke all on function public.semester_selftest(uuid[]) from public, anon, authenticated;
grant execute on function public.semester_selftest(uuid[]) to service_role;

-- Done. You should see a small result table or "Success".
