-- =====================================================================
-- Hitesh Sir portal: announcements
-- Run once in the Supabase SQL Editor (after semesters-1.sql). Safe to run again.
-- Adds one new table. Nothing existing is changed.
-- =====================================================================
create table if not exists public.announcements (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 1 and 120),
  body        text not null default '' check (char_length(body) <= 2000),
  pinned      boolean not null default false,
  expires_at  timestamptz,               -- optional: hidden from students after this moment
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Only trusted server code writes. Signed-in members may read what is currently showing.
revoke all on public.announcements from anon, authenticated;
grant select on public.announcements to authenticated;
grant all on public.announcements to service_role;
alter table public.announcements enable row level security;

drop policy if exists "announcements: members read" on public.announcements;
create policy "announcements: members read" on public.announcements
  for select to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_active_student()) and (expires_at is null or expires_at > now()))
  );

-- Open dashboards refresh by themselves when an announcement changes.
create or replace function public.pulse_on_announcement()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.leaderboard_pulse set at = clock_timestamp() where id = 1;
  return null;
end;
$$;
drop trigger if exists pulse_on_announcement on public.announcements;
create trigger pulse_on_announcement
  after insert or update or delete on public.announcements
  for each statement execute function public.pulse_on_announcement();

-- Done. You should see "Success. No rows returned".
