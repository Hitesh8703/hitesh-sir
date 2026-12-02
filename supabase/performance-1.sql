-- =====================================================================
-- Hitesh Sir portal: performance part 1 (safe reuse of class-wide results)
-- Run once in the Supabase SQL Editor (after announcements.sql). Safe to run again.
--
-- Adds ONE small table with a version number. The database raises the number whenever
-- anything that affects the leaderboards, accolades or cards changes. The website may then
-- reuse its last calculation ONLY while the number is unchanged, so it is never out of date.
-- No existing data, rule, permission or ranking is changed.
-- =====================================================================
create table if not exists public.data_version (
  id  integer primary key default 1 check (id = 1),
  v   bigint not null default 1,
  tx  xid8
);
insert into public.data_version (id) values (1) on conflict do nothing;

revoke all on public.data_version from anon, authenticated;
grant all on public.data_version to service_role;
alter table public.data_version enable row level security;  -- no policies: server code only

-- Runs at the very end of a change (deferred), once per transaction, so it can never make two
-- simultaneous changes wait on each other in a circle.
create or replace function public.bump_data_version()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.data_version set v = v + 1, tx = pg_catalog.pg_current_xact_id()
  where id = 1 and tx is distinct from pg_catalog.pg_current_xact_id();
  return null;
end;
$$;
revoke all on function public.bump_data_version() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'applications', 'subjects', 'papers', 'paper_progress', 'paper_completion_events',
    'paper_publications', 'academic_terms', 'term_subjects', 'term_enrollments', 'term_activity',
    'term_standings', 'accolades', 'student_accolades', 'accolade_rarity', 'accolade_tags',
    'accolade_tag_links', 'accolade_deadlines', 'student_cards', 'card_classes'
  ] loop
    execute format('drop trigger if exists bump_data_version on public.%I', t);
    execute format('create constraint trigger bump_data_version after insert or update or delete on public.%I
                    deferrable initially deferred for each row execute function public.bump_data_version()', t);
  end loop;
  -- This one is rewritten on every engine pass; only a real change matters.
  drop trigger if exists bump_data_version on public.accolade_student_state;
  create constraint trigger bump_data_version after update on public.accolade_student_state
    deferrable initially deferred for each row
    when (old.comeback_armed is distinct from new.comeback_armed)
    execute function public.bump_data_version();
end;
$$;

-- Everything a page needs to know before deciding whether it may reuse a result, in one trip.
create or replace function public.portal_state()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'v', (select v from public.data_version where id = 1),
    'initialized_at', (select initialized_at from public.accolade_engine where id = 1),
    'last_run_at', (select last_run_at from public.accolade_engine where id = 1),
    'due', exists (select 1 from public.academic_terms
                   where starts_at <= now() and begun_at is null and closed_at is null and finalized_at is null)
  );
$$;
revoke all on function public.portal_state() from public, anon, authenticated;
grant execute on function public.portal_state() to service_role;

-- Done. You should see "Success. No rows returned".
