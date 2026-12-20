-- Enable direct access for every Supabase Auth account.
-- This intentionally makes shared OUR WORLD content visible to every registered account.
-- Run after 202612200001_initial_schema.sql. It is safe to run after either the old
-- two-member schema or the updated initial schema.

alter table public.members
  drop constraint if exists members_persona_id_check;

alter table public.members
  add constraint members_persona_id_check
  check (persona_id in ('raouf', 'asia') or persona_id like 'member:%');

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_display_name text;
begin
  v_display_name := coalesce(
    nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 60), ''),
    'عضو'
  );

  insert into public.members (user_id, persona_id, display_name)
  values (new.id, 'member:' || new.id::text, v_display_name)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

-- Backfill users who signed up before the trigger was installed.
insert into public.members (user_id, persona_id, display_name)
select
  u.id,
  'member:' || u.id::text,
  coalesce(
    nullif(left(btrim(u.raw_user_meta_data ->> 'display_name'), 60), ''),
    'عضو'
  )
from auth.users u
where not exists (select 1 from public.members m where m.user_id = u.id)
on conflict (user_id) do nothing;
