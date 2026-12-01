-- =====================================================================
-- Hitesh Sir portal: identity cards part 3 (eleven card classes)
-- Run once in the Supabase SQL Editor. Safe to run again.
--
-- Adds six higher card classes (Obsidian, Celestial, Ethereal, Divine,
-- Transcendent, Apex) and sets the exact thresholds below. Nothing is
-- deleted: serial numbers, accolade history and evolution history stay.
-- Cards are never downgraded.
--
--   Bronze 0 · Silver 4 · Gold 10 · Diamond 15 · Mythic 20 · Obsidian 25
--   Celestial 30 · Ethereal 35 · Divine 40 · Transcendent 45 · Apex 50
-- =====================================================================

-- 1. Allow the new class names (replaces the old five-name check).
do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.card_classes'::regclass and con.contype = 'c'
  loop
    execute format('alter table public.card_classes drop constraint %I', c.conname);
  end loop;
end;
$$;

alter table public.card_classes add constraint card_classes_class_check check (class in (
  'bronze', 'silver', 'gold', 'diamond', 'mythic',
  'obsidian', 'celestial', 'ethereal', 'divine', 'transcendent', 'apex'
));

-- 2. The eleven classes with their exact thresholds.
insert into public.card_classes (class, min_distinct, sort_order) values
  ('bronze', 0, 1), ('silver', 4, 2), ('gold', 10, 3), ('diamond', 15, 4), ('mythic', 20, 5),
  ('obsidian', 25, 6), ('celestial', 30, 7), ('ethereal', 35, 8), ('divine', 40, 9),
  ('transcendent', 45, 10), ('apex', 50, 11)
on conflict (class) do update set min_distinct = excluded.min_distinct, sort_order = excluded.sort_order;

-- 3. Bring every existing card up to date (the database's own upgrade function,
--    which locks each card, never downgrades and records each class passed through).
select public.sync_student_card(p.id, 'backfill')
from public.profiles p
where p.role = 'student';

-- Done. You should see a small result table (one empty row per student) or "Success".
