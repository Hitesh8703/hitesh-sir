-- =====================================================================
-- Hitesh Sir portal: accolades part 5 (live rarity + classification tags)
-- Run once in the Supabase SQL Editor (after accolades-4.sql and cards-3.sql).
-- Safe to run again. Nothing is deleted or reset: students, awards, award
-- history, first/last earned times, card serials and leaderboard stay as they are.
--
--   1. Every accolade gets exactly one primary type: Permanent, Dynamic or Just for Fun.
--      (The real earning/losing behaviour is unchanged.)
--   2. Classification tags (Secret, Competitive, Time-Limited, Milestone, Streak,
--      First-Come, Event-Based, Mastery), many per accolade; new tags can be added later.
--   3. Rarity is calculated by the database from real ownership and recalculated
--      automatically whenever ownership or the student population changes.
--      Every change is written to a rarity history. Nobody can set a rarity by hand.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PRIMARY TYPE (one per accolade)
--    Permanent / Dynamic follow the accolade's real behaviour ("kind").
--    Just for Fun keeps whatever behaviour the accolade already has.
-- ---------------------------------------------------------------------
alter table public.accolades add column if not exists primary_type text;
alter table public.accolades add column if not exists hidden boolean not null default false;
alter table public.accolades add column if not exists tags_seeded_at timestamptz;

update public.accolades
set primary_type = case when rarity = 'warning' or category = 'Just for fun' then 'just_for_fun' else kind end
where primary_type is null;

alter table public.accolades drop constraint if exists accolades_primary_type_check;
alter table public.accolades add constraint accolades_primary_type_check check (
  primary_type in ('permanent', 'dynamic', 'just_for_fun')
  and (primary_type = kind or primary_type = 'just_for_fun')
);

-- ---------------------------------------------------------------------
-- 2. CLASSIFICATION TAGS
-- ---------------------------------------------------------------------
create table if not exists public.accolade_tags (
  id           text primary key check (id ~ '^[a-z][a-z0-9-]{1,39}$'),
  label        text not null check (char_length(label) between 1 and 40),
  description  text not null default '' check (char_length(description) <= 300),
  builtin      boolean not null default false,
  sort_order   integer not null default 100,
  created_at   timestamptz not null default now()
);

create table if not exists public.accolade_tag_links (
  accolade_id  text not null references public.accolades(id) on delete cascade,
  tag_id       text not null references public.accolade_tags(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (accolade_id, tag_id)
);
create index if not exists accolade_tag_links_tag_idx on public.accolade_tag_links (tag_id);

insert into public.accolade_tags (id, label, description, builtin, sort_order) values
  ('secret',       'Secret',       'Hidden from students until they unlock it.', true, 1),
  ('competitive',  'Competitive',  'Involves rankings or performance relative to other students.', true, 2),
  ('time-limited', 'Time-Limited', 'Can only be earned within a time window or before a deadline.', true, 3),
  ('milestone',    'Milestone',    'Reaching a cumulative achievement threshold.', true, 4),
  ('streak',       'Streak',       'Needs consecutive activity or a sustained sequence.', true, 5),
  ('first-come',   'First-Come',   'Limited by the order in which students achieve something.', true, 6),
  ('event-based',  'Event-Based',  'Tied to a specific portal event, semester activity or occasion.', true, 7),
  ('mastery',      'Mastery',      'Comprehensive completion or coverage of a subject or resource set.', true, 8)
on conflict (id) do update set builtin = true;

-- Starting tags for the existing accolades. Applied only once per accolade, so running
-- this file again never re-adds a tag that Hitesh later removed in admin.
insert into public.accolade_tag_links (accolade_id, tag_id)
select v.accolade_id, v.tag_id
from (values
  ('statistics-specialist', 'time-limited'), ('statistics-specialist', 'mastery'),
  ('accounts-ace', 'time-limited'), ('accounts-ace', 'mastery'),
  ('macro-master', 'time-limited'), ('macro-master', 'mastery'),
  ('people-person', 'time-limited'), ('people-person', 'mastery'),
  ('marketing-maven', 'time-limited'), ('marketing-maven', 'mastery'),
  ('first-steps', 'milestone'),
  ('getting-serious', 'milestone'),
  ('paper-crusher', 'milestone'),
  ('academic-machine', 'milestone'),
  ('completionist', 'mastery'), ('completionist', 'milestone'),
  ('on-fire', 'streak'),
  ('unstoppable', 'streak'),
  ('trailblazer', 'competitive'), ('trailblazer', 'first-come'),
  ('ahead-of-the-pack', 'competitive'),
  ('podium-finisher', 'competitive'),
  ('comeback', 'competitive'),
  ('big-brain-energy', 'milestone'),
  ('jack-of-all-trades', 'milestone'),
  ('hidden-gem', 'secret'),
  ('five-star-student', 'mastery'),
  ('no-looking-back', 'milestone'),
  ('dedicated-one', 'milestone'),
  ('subject-loyalist', 'milestone'),
  ('collector', 'milestone'),
  ('enigma', 'secret'),
  ('fresh-off-the-press', 'first-come'), ('fresh-off-the-press', 'time-limited'),
  ('full-spectrum', 'mastery'),
  ('rapid-response', 'time-limited'),
  ('deep-end', 'milestone'),
  ('double-century', 'milestone'),
  ('early-adopter', 'first-come'), ('early-adopter', 'time-limited'),
  ('last-piece', 'competitive'),
  ('ninety-club', 'mastery'),
  ('full-circle-finisher', 'mastery')
) as v(accolade_id, tag_id)
join public.accolades a on a.id = v.accolade_id and a.tags_seeded_at is null
on conflict do nothing;

-- New subject-mastery accolades created later in admin also start as Time-Limited + Mastery.
insert into public.accolade_tag_links (accolade_id, tag_id)
select a.id, t.tag_id
from public.accolades a cross join (values ('time-limited'), ('mastery')) as t(tag_id)
where a.tags_seeded_at is null and a.category = 'Subject mastery' and not a.secret
on conflict do nothing;

-- The protected secret accolade (The Enigma) is always Secret.
insert into public.accolade_tag_links (accolade_id, tag_id)
select a.id, 'secret' from public.accolades a where a.secret
on conflict do nothing;

update public.accolades set tags_seeded_at = now() where tags_seeded_at is null;

-- ---------------------------------------------------------------------
-- 3. KEEPING primary type and "hidden" consistent
--    hidden = shown to a student only once they have earned it (the Secret tag,
--    or the protected secret accolade).
-- ---------------------------------------------------------------------
create or replace function public.accolade_before_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.primary_type is null then
    new.primary_type := new.kind;
  elsif tg_op = 'UPDATE' and new.kind is distinct from old.kind and new.primary_type <> 'just_for_fun' then
    new.primary_type := new.kind;
  end if;
  new.hidden := new.secret or exists (
    select 1 from public.accolade_tag_links l where l.accolade_id = new.id and l.tag_id = 'secret'
  );
  return new;
end;
$$;
drop trigger if exists accolade_before_write on public.accolades;
create trigger accolade_before_write
  before insert or update on public.accolades
  for each row execute function public.accolade_before_write();

create or replace function public.accolade_tag_link_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.tag_id = 'secret' and exists (select 1 from public.accolades a where a.id = old.accolade_id and a.secret) then
      raise exception 'The secret accolade must stay Secret.';
    end if;
    if old.tag_id = 'secret' then
      update public.accolades set updated_at = now() where id = old.accolade_id; -- recomputes "hidden"
    end if;
    return old;
  end if;
  if new.tag_id = 'secret' then
    update public.accolades set updated_at = now() where id = new.accolade_id;
  end if;
  return new;
end;
$$;
drop trigger if exists accolade_tag_link_guard on public.accolade_tag_links;
create trigger accolade_tag_link_guard
  after insert or delete on public.accolade_tag_links
  for each row execute function public.accolade_tag_link_guard();

create or replace function public.accolade_tag_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.builtin then
    raise exception 'Built-in tags cannot be deleted.';
  end if;
  return old;
end;
$$;
drop trigger if exists accolade_tag_guard on public.accolade_tags;
create trigger accolade_tag_guard
  before delete on public.accolade_tags
  for each row execute function public.accolade_tag_guard();

-- Recompute "hidden" and the primary type for every accolade now.
update public.accolades set updated_at = updated_at;
alter table public.accolades alter column primary_type set not null;

-- ---------------------------------------------------------------------
-- 4. RARITY
-- ---------------------------------------------------------------------
create table if not exists public.accolade_rarity (
  accolade_id    text primary key references public.accolades(id) on delete cascade,
  rarity         text check (rarity in ('common', 'uncommon', 'rare', 'exceptional', 'legendary',
                                        'mythical', 'one_of_a_kind', 'unowned', 'unavailable')),
  holders        integer not null default 0,
  eligible       integer not null default 0,
  ownership_pct  numeric,
  reason         text,
  updated_at     timestamptz not null default now()
);

create table if not exists public.accolade_rarity_history (
  id                bigint generated always as identity primary key,
  accolade_id       text not null references public.accolades(id) on delete cascade,
  previous_rarity   text,
  new_rarity        text not null,
  previous_holders  integer,
  new_holders       integer not null,
  eligible          integer not null,
  ownership_pct     numeric,
  reason            text not null,
  created_at        timestamptz not null default now()
);
create index if not exists accolade_rarity_history_acc_idx on public.accolade_rarity_history (accolade_id, id desc);
create index if not exists student_accolades_holders_idx on public.student_accolades (accolade_id, student_id) where is_active;
create index if not exists profiles_active_students_idx on public.profiles (term_id) where role = 'student' and status = 'active';

-- The rarity rule, using exact whole-number comparisons (no rounding).
--   One of a Kind: exactly one holder (always wins). Unowned: nobody. Unavailable: no eligible students.
create or replace function public.accolade_rarity_for(p_holders integer, p_eligible integer)
returns text
language sql immutable set search_path = ''
as $$
  select case
    when p_eligible is null or p_eligible <= 0 then 'unavailable'
    when p_holders is null or p_holders <= 0 then 'unowned'
    when p_holders = 1 then 'one_of_a_kind'
    when p_holders::bigint * 100 > p_eligible::bigint * 60 then 'common'
    when p_holders::bigint * 100 > p_eligible::bigint * 30 then 'uncommon'
    when p_holders::bigint * 100 > p_eligible::bigint * 10 then 'rare'
    when p_holders::bigint * 100 > p_eligible::bigint * 3 then 'exceptional'
    when p_holders::bigint * 100 > p_eligible::bigint * 1 then 'legendary'
    else 'mythical'
  end;
$$;

-- Recalculates one accolade. Locks its rarity row first, so simultaneous awards are
-- counted one after another and never lost. Writes history only when something changed,
-- so calling it again is harmless.
--   Eligible: active student accounts (not admins, not suspended), limited to the
--             accolade's semester when it belongs to one.
--   Holders:  Permanent behaviour -> every student who earned it and still has it on
--             record (kept even after they become inactive).
--             Dynamic behaviour   -> active students who hold it right now.
create or replace function public.recalc_accolade_rarity(p_accolade text, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  a record;
  cur record;
  cur_term uuid;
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
    select t.id into cur_term from public.academic_terms t where t.is_current limit 1;
    select count(*) into e from public.profiles p
    where p.role = 'student' and p.status = 'active'
      and (p.term_id = a.term_id or (p.term_id is null and cur_term is not distinct from a.term_id));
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

create or replace function public.recalc_all_accolade_rarity(p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  a record;
begin
  for a in select id from public.accolades order by id loop
    perform public.recalc_accolade_rarity(a.id, p_reason);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. AUTOMATIC RECALCULATION
-- ---------------------------------------------------------------------

-- a) Awards, losses, regains and removals (only the accolades touched, in a fixed order).
create or replace function public.rarity_after_award_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  x record;
begin
  for x in select n.accolade_id, bool_and(n.retroactive) as historical from new_rows n group by n.accolade_id order by n.accolade_id loop
    perform public.recalc_accolade_rarity(x.accolade_id, case when x.historical then 'historical award (backfill)' else 'accolade earned' end);
  end loop;
  return null;
end;
$$;

create or replace function public.rarity_after_award_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  x record;
begin
  for x in
    select n.accolade_id,
           bool_or(n.is_active and not o.is_active) as gained,
           bool_or(o.is_active and not n.is_active) as lost
    from new_rows n
    join old_rows o on o.student_id = n.student_id and o.accolade_id = n.accolade_id
    where o.is_active is distinct from n.is_active
    group by n.accolade_id
    order by n.accolade_id
  loop
    perform public.recalc_accolade_rarity(x.accolade_id,
      case when x.gained and x.lost then 'accolade regained and lost'
           when x.gained then 'accolade regained' else 'accolade lost' end);
  end loop;
  return null;
end;
$$;

create or replace function public.rarity_after_award_delete()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  x record;
begin
  for x in select distinct o.accolade_id from old_rows o order by o.accolade_id loop
    perform public.recalc_accolade_rarity(x.accolade_id, 'award record removed');
  end loop;
  return null;
end;
$$;

drop trigger if exists rarity_after_award_insert on public.student_accolades;
create trigger rarity_after_award_insert
  after insert on public.student_accolades
  referencing new table as new_rows
  for each statement execute function public.rarity_after_award_insert();

drop trigger if exists rarity_after_award_update on public.student_accolades;
create trigger rarity_after_award_update
  after update on public.student_accolades
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.rarity_after_award_update();

drop trigger if exists rarity_after_award_delete on public.student_accolades;
create trigger rarity_after_award_delete
  after delete on public.student_accolades
  referencing old table as old_rows
  for each statement execute function public.rarity_after_award_delete();

-- b) Student population changes: new account, disabled / reactivated, role or semester
--    changed, account deleted. A failure here never blocks the account change itself.
create or replace function public.rarity_after_profile_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from new_rows where role = 'student') then
    begin
      perform public.recalc_all_accolade_rarity('student account added');
    exception when others then
      raise warning 'Rarity recalculation failed: %', sqlerrm;
    end;
  end if;
  return null;
end;
$$;

create or replace function public.rarity_after_profile_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  why text;
begin
  select string_agg(distinct w, ', ') into why
  from (
    select case
      when o.role is distinct from n.role then 'account role changed'
      when o.status is distinct from n.status and n.status = 'active' then 'student account reactivated'
      when o.status is distinct from n.status then 'student account disabled'
      else 'student semester changed'
    end as w
    from new_rows n join old_rows o on o.id = n.id
    where o.status is distinct from n.status or o.role is distinct from n.role or o.term_id is distinct from n.term_id
  ) s;
  if why is not null then
    begin
      perform public.recalc_all_accolade_rarity(why);
    exception when others then
      raise warning 'Rarity recalculation failed: %', sqlerrm;
    end;
  end if;
  return null;
end;
$$;

create or replace function public.rarity_after_profile_delete()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from old_rows where role = 'student') then
    begin
      perform public.recalc_all_accolade_rarity('student account deleted');
    exception when others then
      raise warning 'Rarity recalculation failed: %', sqlerrm;
    end;
  end if;
  return null;
end;
$$;

drop trigger if exists rarity_after_profile_insert on public.profiles;
create trigger rarity_after_profile_insert
  after insert on public.profiles
  referencing new table as new_rows
  for each statement execute function public.rarity_after_profile_insert();

drop trigger if exists rarity_after_profile_update on public.profiles;
create trigger rarity_after_profile_update
  after update on public.profiles
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.rarity_after_profile_update();

drop trigger if exists rarity_after_profile_delete on public.profiles;
create trigger rarity_after_profile_delete
  after delete on public.profiles
  referencing old table as old_rows
  for each statement execute function public.rarity_after_profile_delete();

-- c) A new accolade, or a change to its behaviour or semester.
create or replace function public.rarity_after_accolade_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.recalc_accolade_rarity(new.id,
    case when tg_op = 'INSERT' then 'accolade added'
         when old.kind is distinct from new.kind then 'ownership behaviour changed'
         else 'accolade semester changed' end);
  return null;
end;
$$;

drop trigger if exists rarity_after_accolade_insert on public.accolades;
create trigger rarity_after_accolade_insert
  after insert on public.accolades
  for each row execute function public.rarity_after_accolade_change();

drop trigger if exists rarity_after_accolade_update on public.accolades;
create trigger rarity_after_accolade_update
  after update on public.accolades
  for each row
  when (old.kind is distinct from new.kind or old.term_id is distinct from new.term_id)
  execute function public.rarity_after_accolade_change();

-- ---------------------------------------------------------------------
-- 6. PERMISSIONS
--    Signed-in members may READ current rarity (for live updates), except for a hidden
--    accolade nobody has earned yet. Nobody but trusted server code can write anything.
-- ---------------------------------------------------------------------
revoke all on public.accolade_tags, public.accolade_tag_links, public.accolade_rarity,
              public.accolade_rarity_history from anon, authenticated;
grant select on public.accolade_rarity to authenticated;
grant all on public.accolade_tags, public.accolade_tag_links, public.accolade_rarity,
             public.accolade_rarity_history to service_role;

alter table public.accolade_tags           enable row level security;
alter table public.accolade_tag_links      enable row level security;
alter table public.accolade_rarity         enable row level security;
alter table public.accolade_rarity_history enable row level security;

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
      )
    )
  );

-- Hidden accolades follow the existing secret rule: their definition is readable only
-- once somebody has earned them.
drop policy if exists "accolades: members read" on public.accolades;
create policy "accolades: members read" on public.accolades
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      is_enabled and (select public.is_active_student())
      and (not (secret or hidden) or exists (select 1 from public.student_accolades sa where sa.accolade_id = accolades.id))
    )
  );

revoke all on function public.recalc_accolade_rarity(text, text) from public, anon, authenticated;
revoke all on function public.recalc_all_accolade_rarity(text) from public, anon, authenticated;
grant execute on function public.recalc_accolade_rarity(text, text) to service_role;
grant execute on function public.recalc_all_accolade_rarity(text) to service_role;

-- Live updates: pages listening for rarity changes refresh by themselves.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'accolade_rarity'
     ) then
    alter publication supabase_realtime add table public.accolade_rarity;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. INITIAL RARITY from the real ownership records (history starts here).
-- ---------------------------------------------------------------------
select public.recalc_all_accolade_rarity('initial calculation');

-- ---------------------------------------------------------------------
-- 8. SELF-TEST (server code only). Runs every rarity scenario on temporary
--    records inside one transaction and then UNDOES everything, so it can never
--    change real data. Called by the developer's test script.
-- ---------------------------------------------------------------------
create or replace function public.rarity_selftest(p_students uuid[])
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  res jsonb := '[]'::jsonb;
  e0 integer;
  s1 uuid := p_students[1]; s2 uuid := p_students[2]; s3 uuid := p_students[3]; s4 uuid := p_students[4];
  rr record;
  ok boolean;
  t uuid;
  n integer;
  c record;
begin
  if coalesce(array_length(p_students, 1), 0) < 4 then raise exception 'need 4 temporary students'; end if;
  if exists (select 1 from public.profiles where id = any(p_students) and (status <> 'suspended' or role <> 'student')) then
    raise exception 'temporary students must be suspended students';
  end if;
  select count(*) into e0 from public.profiles where role = 'student' and status = 'active';

  -- Pure rule: every boundary.
  for c in select * from (values
    (0, 9, 'unowned'), (1, 9, 'one_of_a_kind'), (2, 9, 'rare'), (1, 1000, 'one_of_a_kind'), (5, 0, 'unavailable'),
    (61, 100, 'common'), (60, 100, 'uncommon'), (31, 100, 'uncommon'), (30, 100, 'rare'),
    (11, 100, 'rare'), (10, 100, 'exceptional'), (4, 100, 'exceptional'), (3, 100, 'legendary'),
    (2, 100, 'legendary'), (2, 200, 'mythical'), (1, 100, 'one_of_a_kind'), (3, 300, 'mythical'), (4, 300, 'legendary'),
    (7, 10, 'common'), (6, 10, 'uncommon'), (3, 10, 'rare'), (2, 10, 'rare'), (12, 12, 'common'), (100, 9, 'common')
  ) as v(h, e, want) loop
    res := res || jsonb_build_object('test', format('rule %s of %s', c.h, c.e), 'ok', public.accolade_rarity_for(c.h, c.e) = c.want,
                                     'got', public.accolade_rarity_for(c.h, c.e), 'want', c.want);
  end loop;

  insert into public.accolades (id, name, category, description, criteria, kind, rarity, is_enabled, sort_order)
  values ('zz-selftest-perm', 'Selftest permanent', 'Test', 'x', 'x', 'permanent', 'common', false, 999),
         ('zz-selftest-dyn', 'Selftest dynamic', 'Test', 'x', 'x', 'dynamic', 'common', false, 999);

  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-perm';
  res := res || jsonb_build_object('test', 'zero holders -> unowned', 'ok', rr.rarity = 'unowned' and rr.holders = 0 and rr.eligible = e0, 'got', to_jsonb(rr));
  select primary_type = 'permanent' into ok from public.accolades where id = 'zz-selftest-perm';
  res := res || jsonb_build_object('test', 'new accolade gets its primary type', 'ok', ok);

  update public.profiles set status = 'active' where id = s1;
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-perm';
  res := res || jsonb_build_object('test', 'new active student -> eligible +1', 'ok', rr.eligible = e0 + 1, 'got', to_jsonb(rr));

  insert into public.student_accolades (student_id, accolade_id) values (s1, 'zz-selftest-perm');
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-perm';
  res := res || jsonb_build_object('test', 'exactly one holder -> one of a kind', 'ok', rr.rarity = 'one_of_a_kind' and rr.holders = 1, 'got', to_jsonb(rr));

  begin
    insert into public.student_accolades (student_id, accolade_id) values (s1, 'zz-selftest-perm');
    ok := false;
  exception when unique_violation then ok := true;
  end;
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-perm';
  res := res || jsonb_build_object('test', 'duplicate award refused, still 1 holder', 'ok', ok and rr.holders = 1, 'got', to_jsonb(rr));

  insert into public.student_accolades (student_id, accolade_id) values (s2, 'zz-selftest-perm'); -- s2 is suspended
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-perm';
  res := res || jsonb_build_object('test', 'two holders (one inactive, permanent counts) -> not one of a kind', 'ok',
    rr.holders = 2 and rr.rarity = public.accolade_rarity_for(2, e0 + 1) and rr.rarity <> 'one_of_a_kind', 'got', to_jsonb(rr));

  update public.profiles set status = 'suspended' where id = s1;
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-perm';
  res := res || jsonb_build_object('test', 'permanent kept after holder becomes inactive', 'ok',
    rr.holders = 2 and rr.eligible = e0 and rr.rarity = public.accolade_rarity_for(2, e0), 'got', to_jsonb(rr));

  update public.profiles set status = 'active' where id = s1;
  insert into public.student_accolades (student_id, accolade_id) values (s1, 'zz-selftest-dyn'), (s2, 'zz-selftest-dyn');
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-dyn';
  res := res || jsonb_build_object('test', 'dynamic counts only active current holders', 'ok', rr.holders = 1 and rr.rarity = 'one_of_a_kind', 'got', to_jsonb(rr));

  update public.student_accolades set is_active = false, last_revoked_at = now() where student_id = s1 and accolade_id = 'zz-selftest-dyn';
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-dyn';
  res := res || jsonb_build_object('test', 'dynamic loss removes holder immediately', 'ok', rr.holders = 0 and rr.rarity = 'unowned', 'got', to_jsonb(rr));

  update public.student_accolades set is_active = true, times_earned = times_earned + 1 where student_id = s1 and accolade_id = 'zz-selftest-dyn';
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-dyn';
  res := res || jsonb_build_object('test', 'dynamic regain adds holder back', 'ok', rr.holders = 1 and rr.rarity = 'one_of_a_kind', 'got', to_jsonb(rr));

  for n in 1..3 loop
    update public.student_accolades set is_active = false where student_id = s1 and accolade_id = 'zz-selftest-dyn';
    update public.student_accolades set is_active = true, times_earned = times_earned + 1 where student_id = s1 and accolade_id = 'zz-selftest-dyn';
  end loop;
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-dyn';
  res := res || jsonb_build_object('test', 'repeated lose/regain never inflates holders', 'ok', rr.holders = 1, 'got', to_jsonb(rr));

  update public.profiles set status = 'active' where id = s3;
  update public.student_accolades set is_active = true where student_id = s3 and accolade_id = 'zz-selftest-dyn'; -- no row: no change
  insert into public.student_accolades (student_id, accolade_id) values (s3, 'zz-selftest-dyn');
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-dyn';
  res := res || jsonb_build_object('test', 'second current holder -> leaves one of a kind', 'ok',
    rr.holders = 2 and rr.rarity = public.accolade_rarity_for(2, e0 + 2), 'got', to_jsonb(rr));

  update public.profiles set status = 'suspended' where id = s3;
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-dyn';
  res := res || jsonb_build_object('test', 'disabled student drops out of dynamic holders and eligible', 'ok',
    rr.holders = 1 and rr.eligible = e0 + 1 and rr.rarity = 'one_of_a_kind', 'got', to_jsonb(rr));
  update public.profiles set status = 'active' where id = s3;
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-dyn';
  res := res || jsonb_build_object('test', 'reactivated student counts again', 'ok', rr.holders = 2 and rr.eligible = e0 + 2, 'got', to_jsonb(rr));

  -- Expired permanent accolade: a deadline in the past changes nothing about its holders.
  insert into public.accolade_deadlines (accolade_id, term, deadline) values ('zz-selftest-perm', 'Selftest', now() - interval '1 day');
  perform public.recalc_accolade_rarity('zz-selftest-perm', 'selftest after deadline');
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-perm';
  res := res || jsonb_build_object('test', 'expired permanent keeps its historical holders', 'ok', rr.holders = 2, 'got', to_jsonb(rr));

  -- Accolade limited to a semester with no students: unavailable, never divides by zero.
  insert into public.academic_terms (name) values ('zz selftest term') returning id into t;
  update public.accolades set term_id = t where id = 'zz-selftest-perm';
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-perm';
  res := res || jsonb_build_object('test', 'no eligible students -> unavailable', 'ok', rr.rarity = 'unavailable' and rr.eligible = 0 and rr.ownership_pct is null, 'got', to_jsonb(rr));
  update public.profiles set term_id = t where id = s4;
  update public.profiles set status = 'active' where id = s4;
  select * into rr from public.accolade_rarity where accolade_id = 'zz-selftest-perm';
  res := res || jsonb_build_object('test', 'semester-limited denominator', 'ok', rr.eligible = 1 and rr.holders = 2, 'got', to_jsonb(rr));

  -- History: every recorded change is consistent with the previous one.
  select count(*) into n from public.accolade_rarity_history h
  where h.accolade_id in ('zz-selftest-perm', 'zz-selftest-dyn')
    and h.previous_rarity is not null
    and h.previous_holders is distinct from (
      select h2.new_holders from public.accolade_rarity_history h2
      where h2.accolade_id = h.accolade_id and h2.id < h.id order by h2.id desc limit 1);
  res := res || jsonb_build_object('test', 'history chain is consistent', 'ok', n = 0,
    'got', (select count(*) from public.accolade_rarity_history where accolade_id in ('zz-selftest-perm', 'zz-selftest-dyn')));
  select count(*) into n from public.accolade_rarity_history where accolade_id = 'zz-selftest-dyn' and reason in ('accolade lost', 'accolade regained');
  res := res || jsonb_build_object('test', 'history records losses and regains with reasons', 'ok', n = 8, 'got', n);

  -- Recalculating again changes nothing (idempotent).
  select count(*) into n from public.accolade_rarity_history;
  perform public.recalc_all_accolade_rarity('selftest repeat');
  res := res || jsonb_build_object('test', 'recalculation is idempotent', 'ok', n = (select count(*) from public.accolade_rarity_history));

  -- Tags: several per accolade; the secret accolade cannot lose Secret; built-in tags stay.
  insert into public.accolade_tag_links (accolade_id, tag_id) values ('zz-selftest-perm', 'secret'), ('zz-selftest-perm', 'milestone'), ('zz-selftest-perm', 'competitive');
  select hidden into ok from public.accolades where id = 'zz-selftest-perm';
  res := res || jsonb_build_object('test', 'Secret tag hides the accolade', 'ok', ok);
  delete from public.accolade_tag_links where accolade_id = 'zz-selftest-perm' and tag_id = 'secret';
  select not hidden into ok from public.accolades where id = 'zz-selftest-perm';
  res := res || jsonb_build_object('test', 'removing Secret shows it again', 'ok', ok);
  begin
    delete from public.accolade_tag_links where accolade_id = 'enigma' and tag_id = 'secret';
    ok := not exists (select 1 from public.accolades where id = 'enigma');
  exception when others then ok := true;
  end;
  res := res || jsonb_build_object('test', 'secret accolade keeps Secret', 'ok', ok);
  begin
    delete from public.accolade_tags where id = 'mastery';
    ok := false;
  exception when others then ok := true;
  end;
  res := res || jsonb_build_object('test', 'built-in tag cannot be deleted', 'ok', ok);
  begin
    update public.accolades set primary_type = 'dynamic' where id = 'zz-selftest-perm';
    ok := false;
  exception when check_violation then ok := true;
  end;
  res := res || jsonb_build_object('test', 'primary type cannot contradict real behaviour', 'ok', ok);

  raise exception 'RARITY_SELFTEST %', res::text;
end;
$$;
revoke all on function public.rarity_selftest(uuid[]) from public, anon, authenticated;
grant execute on function public.rarity_selftest(uuid[]) to service_role;

-- Done. You should see a small result table or "Success".
