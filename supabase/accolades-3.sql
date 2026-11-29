-- =====================================================================
-- HITESH SIR — ACCOLADES UPDATE 3: SUBJECT MASTERY DEADLINES
-- Run ONCE in Supabase → SQL Editor (after accolades-2.sql). Safe to run again.
-- Nothing is deleted or reset: progress, accounts and earned accolades are kept.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Completion history that survives everything
--    - "Remove as completed" is now logged too (event = 'uncompleted').
--    - History is kept even if a PDF is later deleted (so a deletion after a
--      deadline can never change who qualified).
-- ---------------------------------------------------------------------
alter table public.paper_completion_events
  add column if not exists event text not null default 'completed';
alter table public.paper_completion_events drop constraint if exists paper_completion_events_event_check;
alter table public.paper_completion_events
  add constraint paper_completion_events_event_check check (event in ('completed', 'uncompleted'));
alter table public.paper_completion_events drop constraint if exists paper_completion_events_paper_id_fkey;

create or replace function public.log_completion()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    insert into public.paper_completion_events (student_id, paper_id, completed_at, source, event)
    values (new.student_id, new.paper_id, new.completed_at, 'live', 'completed');
  elsif tg_op = 'UPDATE' and old.status = 'completed' and new.status is distinct from 'completed' then
    insert into public.paper_completion_events (student_id, paper_id, completed_at, source, event)
    values (new.student_id, new.paper_id, now(), 'live', 'uncompleted');
  end if;
  return new;
end;
$$;

-- One honest observation for the past: papers that are NOT completed right now but whose
-- last logged event says "completed" were un-completed at some unknown earlier time. We
-- record what we can see — "not completed as of now" — stamped with the current time.
-- (Every deadline is in the future at this point, so this is exact for deadline checks.)
insert into public.paper_completion_events (student_id, paper_id, completed_at, source, event)
select pp.student_id, pp.paper_id, now(), 'backfill', 'uncompleted'
from public.paper_progress pp
where pp.status <> 'completed'
  and (
    select e.event from public.paper_completion_events e
    where e.student_id = pp.student_id and e.paper_id = pp.paper_id
    order by e.id desc limit 1
  ) = 'completed';

-- ---------------------------------------------------------------------
-- 2. Publication log: when each PDF was published (and deleted, if ever)
--    Used to freeze each subject's resource set exactly at its deadline.
-- ---------------------------------------------------------------------
create table if not exists public.paper_publications (
  paper_id      uuid primary key,              -- no foreign key: survives deletion
  subject_id    uuid not null,
  title         text not null,
  published_at  timestamptz not null,
  deleted_at    timestamptz
);
create index if not exists paper_publications_subject_idx on public.paper_publications (subject_id);

insert into public.paper_publications (paper_id, subject_id, title, published_at)
select p.id, p.subject_id, p.title, p.created_at from public.papers p
on conflict (paper_id) do nothing;

create or replace function public.log_publication()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.paper_publications (paper_id, subject_id, title, published_at)
    values (new.id, new.subject_id, new.title, now())
    on conflict (paper_id) do nothing;
    return new;
  else
    update public.paper_publications set deleted_at = now() where paper_id = old.id and deleted_at is null;
    return old;
  end if;
end;
$$;
drop trigger if exists log_publication on public.papers;
create trigger log_publication
  after insert or delete on public.papers
  for each row execute function public.log_publication();

-- ---------------------------------------------------------------------
-- 3. Deadlines (per subject accolade and academic term) + audit trail
-- ---------------------------------------------------------------------
create table if not exists public.accolade_deadlines (
  id             bigint generated always as identity primary key,
  accolade_id    text not null references public.accolades(id) on delete cascade,
  term           text not null check (char_length(term) between 1 and 80),
  deadline       timestamptz not null,
  created_at     timestamptz not null default now(),
  superseded_at  timestamptz          -- set when replaced; the active row has none
);
create unique index if not exists accolade_deadlines_one_active
  on public.accolade_deadlines (accolade_id) where superseded_at is null;

create table if not exists public.accolade_deadline_audit (
  id            bigint generated always as identity primary key,
  accolade_id   text not null,
  action        text not null check (action in ('created', 'changed', 'new_term')),
  old_term      text,
  new_term      text not null,
  old_deadline  timestamptz,
  new_deadline  timestamptz not null,
  reason        text,
  created_at    timestamptz not null default now()
);

-- This term's deadlines (12:00 PM India time = 06:30 UTC). Only added if not set yet.
insert into public.accolade_deadlines (accolade_id, term, deadline)
select v.accolade_id, 'Term 1 · 2026', v.deadline::timestamptz
from (values
  ('statistics-specialist', '2026-12-07 12:00:00+05:30'),
  ('accounts-ace',          '2026-12-02 12:00:00+05:30'),
  ('macro-master',          '2026-11-30 12:00:00+05:30'),
  ('people-person',         '2026-12-05 12:00:00+05:30'),
  ('marketing-maven',       '2026-12-04 12:00:00+05:30')
) as v(accolade_id, deadline)
where not exists (
  select 1 from public.accolade_deadlines d where d.accolade_id = v.accolade_id and d.superseded_at is null
);

insert into public.accolade_deadline_audit (accolade_id, action, new_term, new_deadline, reason)
select d.accolade_id, 'created', d.term, d.deadline, 'Initial deadlines for this term'
from public.accolade_deadlines d
where d.superseded_at is null
  and not exists (select 1 from public.accolade_deadline_audit a where a.accolade_id = d.accolade_id);

-- ---------------------------------------------------------------------
-- 4. Permissions: everyone signed in may READ deadlines; only server code writes.
-- ---------------------------------------------------------------------
revoke all on public.paper_publications, public.accolade_deadlines, public.accolade_deadline_audit from anon, authenticated;
grant select on public.accolade_deadlines to authenticated;
grant all on public.paper_publications, public.accolade_deadlines, public.accolade_deadline_audit to service_role;
alter table public.paper_publications enable row level security;
alter table public.accolade_deadlines enable row level security;
alter table public.accolade_deadline_audit enable row level security;

drop policy if exists "deadlines: members read" on public.accolade_deadlines;
create policy "deadlines: members read" on public.accolade_deadlines
  for select to authenticated
  using ((select public.is_admin()) or (select public.is_active_student()));

-- Done. You should see "Success. No rows returned".
