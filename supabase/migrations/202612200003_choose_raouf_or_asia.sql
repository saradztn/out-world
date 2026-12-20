-- Replace generic signup membership with explicit account identity selection.
-- Run after 202612200001_initial_schema.sql. Safe after the deprecated 0002 migration.

-- Stop automatic generic memberships created by the deprecated migration.
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_auth_user();

-- Convert existing generic rows into an internal pending state. These accounts
-- cannot access application data until they claim one of the two allowed identities.
alter table public.members drop constraint if exists members_persona_id_check;
update public.members
set persona_id = 'pending:' || user_id::text
where persona_id like 'member:%';
alter table public.members
  add constraint members_persona_id_check
  check (persona_id in ('raouf', 'asia') or persona_id like 'pending:%');

create or replace function public.is_our_world_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.members m
    where m.user_id = auth.uid() and m.persona_id in ('raouf', 'asia')
  );
$$;

create or replace function public.claim_member_persona(p_persona_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_existing_persona text;
  v_display_name text;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_persona_id is null or p_persona_id not in ('raouf', 'asia') then
    raise exception 'invalid_persona' using errcode = '22023';
  end if;

  select persona_id into v_existing_persona
  from public.members
  where user_id = v_user
  for update;

  if v_existing_persona = p_persona_id then
    return true;
  end if;
  if v_existing_persona in ('raouf', 'asia') then
    raise exception 'identity_already_selected' using errcode = '23505';
  end if;
  if exists (
    select 1 from public.members
    where persona_id = p_persona_id and user_id <> v_user
  ) then
    raise exception 'identity_unavailable' using errcode = '23505';
  end if;

  v_display_name := case p_persona_id when 'raouf' then 'رؤوف' else 'آسيا' end;
  if v_existing_persona is null then
    insert into public.members (user_id, persona_id, display_name)
    values (v_user, p_persona_id, v_display_name);
  else
    update public.members
    set persona_id = p_persona_id, display_name = v_display_name
    where user_id = v_user;
  end if;

  return true;
exception
  when unique_violation then
    raise exception 'identity_unavailable' using errcode = '23505';
end;
$$;

revoke all on function public.claim_member_persona(text) from public, anon, authenticated;
grant execute on function public.claim_member_persona(text) to authenticated;
revoke all on function public.is_our_world_member() from public, anon;
grant execute on function public.is_our_world_member() to authenticated;
