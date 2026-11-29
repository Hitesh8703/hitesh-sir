-- =====================================================================
-- HITESH SIR — ACCOLADES UPDATE 2
--   1. On Fire and Unstoppable become PERMANENT milestones.
--   2. The secret accolade ("The Enigma"), one hidden path per student.
-- Run ONCE in Supabase → SQL Editor (after accolades.sql). Safe to run again.
-- Nothing is deleted or reset: progress, accounts and earned accolades are kept.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Streak milestones are permanent (the streak itself still resets).
-- ---------------------------------------------------------------------
update public.accolades set
  kind = 'permanent',
  description = 'Three days in a row of real practice.',
  criteria = 'Complete at least one new question paper on 3 consecutive calendar days (India time). Yours forever once reached, even if the streak later breaks.',
  updated_at = now()
where id = 'on-fire';

update public.accolades set
  kind = 'permanent',
  description = 'A full week of relentless practice.',
  criteria = 'Complete at least one new question paper on 7 consecutive calendar days (India time). Yours forever once reached, even if the streak later breaks.',
  updated_at = now()
where id = 'unstoppable';

-- Anyone who held them keeps them (they can no longer be revoked).

-- ---------------------------------------------------------------------
-- 2. The secret accolade definition
-- ---------------------------------------------------------------------
alter table public.accolades add column if not exists secret boolean not null default false;

alter table public.accolades drop constraint if exists accolades_rarity_check;
alter table public.accolades add constraint accolades_rarity_check
  check (rarity in ('common', 'uncommon', 'rare', 'exceptional', 'warning', 'secret'));

insert into public.accolades (id, sort_order, name, category, kind, rarity, manual_only, secret, artwork, description, criteria)
values ('enigma', 33, 'The Enigma', 'Secret', 'permanent', 'secret', false, true, '/accolades/secret/enigma',
  'Some doors open for one person only. This student found theirs.',
  'Secret. Every student has their own hidden path, known to no one — not even Hitesh Sir. It stays secret even after it is found.')
on conflict (id) do update
  set name = excluded.name, category = excluded.category, kind = excluded.kind, rarity = excluded.rarity,
      secret = excluded.secret, artwork = excluded.artwork, description = excluded.description,
      criteria = excluded.criteria, sort_order = excluded.sort_order, updated_at = now();

-- Students can read the secret definition ONLY once somebody has earned it.
drop policy if exists "accolades: members read" on public.accolades;
create policy "accolades: members read" on public.accolades
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      is_enabled and (select public.is_active_student())
      and (not secret or exists (select 1 from public.student_accolades sa where sa.accolade_id = accolades.id))
    )
  );

-- ---------------------------------------------------------------------
-- 3. Server-only storage for the secret paths
-- Each path is stored ONLY encrypted (AES-256-GCM; the key never touches the database).
-- path_hash is a keyed hash used to guarantee no two students share a path.
-- Recent actions are encrypted too. No signed-in user (student or admin) can read
-- these tables through the website or the public API: there are no policies at all.
-- ---------------------------------------------------------------------
create table if not exists public.enigma_paths (
  student_id    uuid primary key references public.profiles(id) on delete cascade,
  path_cipher   text not null,
  path_hash     text not null unique,
  recent_cipher text,
  version       integer not null default 0,
  assigned_at   timestamptz not null default now(),
  earned_at     timestamptz
);

-- One row per signed interaction token ever accepted: stops replays and double counting.
create table if not exists public.enigma_used_tokens (
  nonce       text primary key,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  used_at     timestamptz not null default now()
);
create index if not exists enigma_used_tokens_age_idx on public.enigma_used_tokens (used_at);

revoke all on public.enigma_paths, public.enigma_used_tokens from anon, authenticated;
grant all on public.enigma_paths, public.enigma_used_tokens to service_role;
alter table public.enigma_paths enable row level security;
alter table public.enigma_used_tokens enable row level security;

-- Done. You should see "Success. No rows returned".
