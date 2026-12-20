-- Run only after 202612200001_initial_schema.sql and after creating exactly two
-- Auth users in Supabase Dashboard > Authentication > Users.
-- Replace both placeholder UUIDs with the Auth user IDs shown in that dashboard.
-- Then paste this script into Supabase Dashboard > SQL Editor and run once.
-- This only links the two accounts and creates empty default profiles/preferences.

do $$
declare
  v_raouf uuid := 'REPLACE_WITH_RAOUF_AUTH_UUID'::uuid;
  v_asia uuid := 'REPLACE_WITH_ASIA_AUTH_UUID'::uuid;
begin
  if v_raouf = v_asia then
    raise exception 'Raouf and Asia must use two different Auth UUIDs';
  end if;

  if not exists (select 1 from auth.users where id = v_raouf) then
    raise exception 'Raouf Auth UUID was not found in this Supabase project';
  end if;

  if not exists (select 1 from auth.users where id = v_asia) then
    raise exception 'Asia Auth UUID was not found in this Supabase project';
  end if;

  if exists (
    select 1 from public.members
    where persona_id = 'raouf' and user_id <> v_raouf
  ) then
    raise exception 'The raouf identity is already linked to a different Auth user';
  end if;

  if exists (
    select 1 from public.members
    where persona_id = 'asia' and user_id <> v_asia
  ) then
    raise exception 'The asia identity is already linked to a different Auth user';
  end if;

  insert into public.members (user_id, persona_id, display_name, is_admin)
  values
    (v_raouf, 'raouf', 'رؤوف', true),
    (v_asia, 'asia', 'آسيا', true)
  on conflict (user_id) do update
    set persona_id = excluded.persona_id,
        display_name = excluded.display_name,
        is_admin = true;

  insert into public.profiles (user_id)
  values (v_raouf), (v_asia)
  on conflict (user_id) do nothing;

  insert into public.user_preferences (user_id)
  values (v_raouf), (v_asia)
  on conflict (user_id) do nothing;
end;
$$;
