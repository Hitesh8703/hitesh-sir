-- =====================================================================
-- Hitesh's Portal: Sign Up with approval
-- Run ONCE in the Supabase SQL Editor. Safe to run again.
--
-- No existing account, password, email, application, progress, accolade, card or ranking
-- is changed. Existing access rules stay exactly as they are.
-- =====================================================================

-- 1. User IDs, and the login that belongs to a registration. Earlier students and earlier
--    applications simply have none (nothing is invented for them).
alter table public.profiles     add column if not exists username   text;
alter table public.applications add column if not exists username   text;
alter table public.applications add column if not exists account_id uuid;  -- login chosen at Sign Up (null = earlier application)

alter table public.applications drop constraint if exists applications_username_ok;
alter table public.applications add constraint applications_username_ok
  check (username is null or username ~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,29}$');

create unique index if not exists profiles_username_unique
  on public.profiles (lower(username)) where username is not null;
-- Waiting and rejected registrations keep their User ID and email reserved.
-- (Once approved, the profile itself reserves them.)
create unique index if not exists applications_username_unique
  on public.applications (lower(username)) where username is not null and status in ('pending', 'rejected');
create unique index if not exists applications_account_email_unique
  on public.applications (lower(email)) where account_id is not null and status in ('pending', 'rejected');
create unique index if not exists applications_account_unique
  on public.applications (account_id) where account_id is not null;

-- 2. A login on its own is NOT a student. A profile (which every access rule requires) now
--    appears only when Hitesh approves. Existing profiles are not touched.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  return new;
end;
$$;

-- 3. Approve a registration: one all-or-nothing step, only for Hitesh. The row is locked, so
--    two clicks (or approve + reject together) can never both succeed. The password chosen at
--    Sign Up is not read or changed.
create or replace function public.approve_registration(p_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  a public.applications%rowtype;
  login_email text;
begin
  if not public.is_admin() then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  select * into a from public.applications where id = p_id for update;
  if not found then return 'not_found'; end if;
  if a.status <> 'pending' then return 'already_reviewed'; end if;
  if a.account_id is null then return 'no_login'; end if;
  select lower(email) into login_email from auth.users where id = a.account_id;
  if login_email is null then return 'login_missing'; end if;
  if login_email <> lower(a.email) then return 'email_changed'; end if;
  if exists (select 1 from public.profiles where id = a.account_id or lower(email) = lower(a.email)) then
    return 'email_taken';
  end if;
  if exists (select 1 from public.profiles where lower(username) = lower(a.username)) then
    return 'username_taken';
  end if;

  insert into public.profiles (id, email, full_name, role, status, must_change_password, username, term_id)
  values (a.account_id, lower(a.email), a.full_name, 'student', 'active', false, a.username,
          (select id from public.academic_terms where is_current limit 1));
  update public.applications
  set status = 'approved', reviewed_at = now(), student_id = a.account_id
  where id = p_id;
  return 'approved';
end;
$$;
revoke all on function public.approve_registration(uuid) from public, anon;
grant execute on function public.approve_registration(uuid) to authenticated;  -- refuses everyone but Hitesh (checked above)

-- Done. You should see "Success. No rows returned".
