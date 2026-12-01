-- =====================================================================
-- Hitesh Sir portal: identity cards part 2 (automatic, instant evolution)
-- Run once in the Supabase SQL Editor. Safe to run again.
--
-- The database itself now upgrades a student's card the moment a NEW accolade
-- type is recorded for them, whichever way it was earned (automatic rules,
-- historical backfill, The Hidden Gem, The Enigma). Cards never go down.
-- =====================================================================

-- Recomputes one student's card class from the accolade types they have EVER earned.
create or replace function public.sync_student_card(p_student uuid, p_via text default 'automatic')
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  n            integer;
  cur_class    text;
  cur_order    integer;
  target_class text;
  target_order integer;
  step         record;
begin
  if not exists (select 1 from public.profiles where id = p_student and role = 'student') then
    return;
  end if;

  -- New student: a Bronze card with the next serial number (checked first, so serial
  -- numbers are never used up by students who already have a card).
  if not exists (select 1 from public.student_cards where student_id = p_student) then
    insert into public.student_cards (student_id, card_class, seen_class, class_since)
    values (p_student, 'bronze', 'bronze', now())
    on conflict (student_id) do nothing;
  end if;

  -- Lock this student's card FIRST, so two awards at the same moment are handled
  -- one after the other (the second then counts the first one's accolade too).
  select c.card_class, k.sort_order into cur_class, cur_order
  from public.student_cards c
  join public.card_classes k on k.class = c.card_class
  where c.student_id = p_student
  for update of c;
  if cur_class is null then
    return;
  end if;

  -- Distinct accolade types ever earned (losing a dynamic one never removes its row).
  select count(distinct accolade_id) into n from public.student_accolades where student_id = p_student;

  select class, sort_order into target_class, target_order
  from public.card_classes where min_distinct <= n
  order by sort_order desc limit 1;

  if target_class is null or target_order <= cur_order then
    return; -- already at (or above) the right class: never downgrade
  end if;

  update public.student_cards set card_class = target_class, class_since = now() where student_id = p_student;

  -- Record every class passed through (Bronze -> Gold also records Silver), once each.
  for step in
    select class from public.card_classes
    where sort_order > cur_order and sort_order <= target_order
    order by sort_order
  loop
    insert into public.card_evolutions (student_id, from_class, to_class, distinct_count, via)
    values (p_student, cur_class, step.class, n, case when p_via = 'backfill' then 'backfill' else 'automatic' end)
    on conflict (student_id, to_class) do nothing;
    cur_class := step.class;
  end loop;
end;
$$;

revoke all on function public.sync_student_card(uuid, text) from public, anon, authenticated;
grant execute on function public.sync_student_card(uuid, text) to service_role;

-- Runs inside the same transaction as every new accolade record.
create or replace function public.card_on_new_accolade()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.sync_student_card(new.student_id, 'automatic');
  return new;
end;
$$;
revoke all on function public.card_on_new_accolade() from public, anon, authenticated;

drop trigger if exists card_on_new_accolade on public.student_accolades;
create trigger card_on_new_accolade
  after insert on public.student_accolades
  for each row execute function public.card_on_new_accolade();

-- Historical backfill: bring every existing card up to date right now (idempotent).
select public.sync_student_card(p.id, 'backfill')
from public.profiles p
where p.role = 'student';

-- Live updates: let signed-in members' browsers hear card changes instantly
-- (Row Level Security still decides who may see each row).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'student_cards'
     ) then
    alter publication supabase_realtime add table public.student_cards;
  end if;
end;
$$;

-- Done. You should see a small result table (one empty row per student) or "Success".
