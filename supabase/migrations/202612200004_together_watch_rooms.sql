-- TOGETHER: anonymous watch rooms, serialized playback state and private room messaging.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.watch_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique check (room_code ~ '^[0-9]{8}$'),
  host_user_id uuid not null references auth.users(id) on delete cascade,
  current_video_id text check (current_video_id is null or current_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  current_position double precision not null default 0 check (current_position >= 0),
  playback_state text not null default 'paused' check (playback_state in ('paused','playing','buffering','loading','ended')),
  playback_rate double precision not null default 1 check (playback_rate between 0.25 and 2),
  state_version bigint not null default 0,
  state_updated_at timestamptz not null default now(),
  resume_at timestamptz,
  resume_after_buffering boolean not null default false,
  host_controls_only boolean not null default false,
  allow_guest_video_change boolean not null default false,
  room_theme text not null default 'midnight',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '4 hours'
);
create index if not exists watch_rooms_expiry_idx on public.watch_rooms (expires_at);

create table if not exists public.watch_room_participants (
  room_id uuid not null references public.watch_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  role text not null check (role in ('host','guest')),
  is_ready boolean not null default false,
  is_buffering boolean not null default false,
  last_seen_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists watch_room_participants_user_idx on public.watch_room_participants (user_id, room_id);

create table if not exists public.watch_room_events (
  id uuid primary key,
  room_id uuid not null references public.watch_rooms(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  state_version bigint not null,
  created_at timestamptz not null default now()
);
create index if not exists watch_room_events_room_idx on public.watch_room_events (room_id, state_version desc);

create table if not exists public.watch_room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.watch_rooms(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  content text not null check (char_length(content) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists watch_room_messages_recent_idx on public.watch_room_messages (room_id, created_at desc);

alter table public.watch_rooms enable row level security;
alter table public.watch_room_participants enable row level security;
alter table public.watch_room_events enable row level security;
alter table public.watch_room_messages enable row level security;

create table if not exists public.watch_room_join_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  bucket_start timestamptz not null,
  attempt_count integer not null default 0,
  primary key (user_id, bucket_start)
);
create table if not exists public.watch_room_message_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  bucket_start timestamptz not null,
  message_count integer not null default 0,
  primary key (user_id, bucket_start)
);
alter table public.watch_room_join_attempts enable row level security;
alter table public.watch_room_message_limits enable row level security;

create or replace function public.is_watch_room_member(p_room_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.watch_room_participants p where p.room_id = p_room_id and p.user_id = auth.uid())
$$;
revoke all on function public.is_watch_room_member(uuid) from public;
grant execute on function public.is_watch_room_member(uuid) to authenticated;

-- A room is visible only after the current guest session has joined it.
drop policy if exists "watch rooms members read" on public.watch_rooms;
create policy "watch rooms members read" on public.watch_rooms for select to authenticated using (public.is_watch_room_member(id));
drop policy if exists "watch participants members read" on public.watch_room_participants;
create policy "watch participants members read" on public.watch_room_participants for select to authenticated using (public.is_watch_room_member(room_id));
drop policy if exists "watch messages members read" on public.watch_room_messages;
create policy "watch messages members read" on public.watch_room_messages for select to authenticated using (public.is_watch_room_member(room_id));
drop policy if exists "watch messages members send" on public.watch_room_messages;
drop policy if exists "watch messages sender delete" on public.watch_room_messages;
create policy "watch messages sender delete" on public.watch_room_messages for delete to authenticated using (sender_id = auth.uid() and public.is_watch_room_member(room_id));

-- Realtime private-channel authorization: channel topic is `watch:<room UUID>`.
drop policy if exists "watch realtime members read" on realtime.messages;
create policy "watch realtime members read" on realtime.messages for select to authenticated
  using (
    realtime.topic() like 'watch:%'
    and exists (
      select 1 from public.watch_room_participants p
      where p.room_id = substring(realtime.topic() from 7)::uuid and p.user_id = auth.uid()
    )
  );
drop policy if exists "watch realtime members send" on realtime.messages;
create policy "watch realtime members send" on realtime.messages for insert to authenticated
  with check (
    realtime.topic() like 'watch:%'
    and exists (
      select 1 from public.watch_room_participants p
      where p.room_id = substring(realtime.topic() from 7)::uuid and p.user_id = auth.uid()
    )
  );

create or replace function public.create_watch_room(p_display_name text, p_theme text default 'midnight')
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_user uuid := auth.uid();
  v_room public.watch_rooms;
  v_code text;
  v_name text := left(trim(coalesce(p_display_name, '')), 24);
begin
  if v_user is null then raise exception 'guest_session_required' using errcode = '28000'; end if;
  if char_length(v_name) < 1 then raise exception 'display_name_required' using errcode = '22023'; end if;
  loop
    v_code := lpad((10000000 + (substr(translate(replace(gen_random_uuid()::text, '-', ''), 'abcdef', '012345'), 1, 16)::bigint % 90000000))::text, 8, '0');
    exit when not exists (select 1 from public.watch_rooms where room_code = v_code);
  end loop;
  insert into public.watch_rooms(room_code, host_user_id, room_theme)
    values(v_code, v_user, case when p_theme in ('midnight','galaxy','rose','neon','luxury','sunset','rain','cozy','aurora','minimal') then p_theme else 'midnight' end)
    returning * into v_room;
  insert into public.watch_room_participants(room_id, user_id, display_name, role)
    values(v_room.id, v_user, v_name, 'host');
  return to_jsonb(v_room);
end; $$;

create or replace function public.join_watch_room(p_room_code text, p_display_name text)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_user uuid := auth.uid();
  v_room public.watch_rooms;
  v_count integer;
  v_attempt integer;
  v_bucket timestamptz := date_trunc('minute', now());
  v_name text := left(trim(coalesce(p_display_name, '')), 24);
begin
  if v_user is null then raise exception 'guest_session_required' using errcode = '28000'; end if;
  if p_room_code !~ '^[0-9]{8}$' or char_length(v_name) < 1 then raise exception 'invalid_room_code' using errcode = '22023'; end if;
  delete from public.watch_room_join_attempts where user_id = v_user and bucket_start < now() - interval '3 hours';
  insert into public.watch_room_join_attempts(user_id, bucket_start, attempt_count) values(v_user, v_bucket, 1)
    on conflict (user_id, bucket_start) do update set attempt_count = public.watch_room_join_attempts.attempt_count + 1
    returning attempt_count into v_attempt;
  if v_attempt > 12 then return jsonb_build_object('error', 'rate_limited'); end if;
  select * into v_room from public.watch_rooms where room_code = p_room_code for update;
  if not found or v_room.expires_at <= now() then raise exception 'room_not_found_or_expired' using errcode = 'P0002'; end if;
  if exists(select 1 from public.watch_room_participants where room_id = v_room.id and user_id = v_user) then
    update public.watch_room_participants set last_seen_at = now() where room_id = v_room.id and user_id = v_user;
    return to_jsonb(v_room);
  end if;
  select count(*) into v_count from public.watch_room_participants where room_id = v_room.id;
  if v_count >= 2 then raise exception 'room_full' using errcode = 'P0001'; end if;
  insert into public.watch_room_participants(room_id, user_id, display_name, role)
    values(v_room.id, v_user, v_name, 'guest');
  return to_jsonb(v_room);
end; $$;

create or replace function public.watch_room_control(
  p_room_id uuid,
  p_event_id uuid,
  p_action text,
  p_position double precision default null,
  p_rate double precision default null,
  p_video_id text default null
) returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_user uuid := auth.uid();
  v_room public.watch_rooms;
  v_role text;
  v_count integer;
  v_all_ready boolean;
  v_any_buffering boolean;
begin
  if v_user is null then raise exception 'guest_session_required' using errcode = '28000'; end if;
  select role into v_role from public.watch_room_participants where room_id = p_room_id and user_id = v_user;
  if v_role is null then raise exception 'room_membership_required' using errcode = '42501'; end if;
  select * into v_room from public.watch_rooms where id = p_room_id and expires_at > now() for update;
  if not found then raise exception 'room_expired' using errcode = 'P0002'; end if;
  if exists(select 1 from public.watch_room_events where id = p_event_id) then return to_jsonb(v_room); end if;
  if p_action not in ('play','pause','seek','rate','buffering','ready','disconnect','video','ended','setting') then raise exception 'invalid_action' using errcode = '22023'; end if;
  if v_room.host_controls_only and v_role <> 'host' and p_action in ('play','pause','seek','rate','video','ended') then raise exception 'host_controls_only' using errcode = '42501'; end if;
  if p_action = 'video' and v_role <> 'host' and (v_room.host_controls_only or not v_room.allow_guest_video_change) then raise exception 'host_controls_only' using errcode = '42501'; end if;
  if p_action = 'setting' and v_role <> 'host' then raise exception 'host_controls_only' using errcode = '42501'; end if;

  if p_action = 'buffering' then
    update public.watch_room_participants set is_buffering = true, is_ready = false, last_seen_at = now() where room_id = p_room_id and user_id = v_user;
    update public.watch_rooms set
      resume_after_buffering = resume_after_buffering or playback_state = 'playing',
      playback_state = 'buffering', resume_at = null,
      current_position = greatest(0, coalesce(p_position, current_position)), state_updated_at = now(), updated_at = now(), state_version = state_version + 1
      where id = p_room_id returning * into v_room;
  elsif p_action = 'disconnect' then
    update public.watch_room_participants set is_ready = false, is_buffering = false where room_id = p_room_id and user_id <> v_user;
    update public.watch_rooms set resume_after_buffering = resume_after_buffering or playback_state = 'playing', playback_state = case when playback_state = 'playing' then 'buffering' else playback_state end, resume_at = null, current_position = greatest(0, coalesce(p_position, current_position)), state_updated_at = now(), updated_at = now(), state_version = state_version + 1 where id = p_room_id returning * into v_room;
  elsif p_action = 'ready' then
    update public.watch_room_participants set is_ready = true, is_buffering = false, last_seen_at = now() where room_id = p_room_id and user_id = v_user;
    select count(*), bool_and(is_ready), bool_or(is_buffering) into v_count, v_all_ready, v_any_buffering from public.watch_room_participants where room_id = p_room_id;
    if v_room.resume_after_buffering and v_count = 2 and v_all_ready and not coalesce(v_any_buffering, false) then
      update public.watch_rooms set playback_state = 'playing', resume_after_buffering = false, resume_at = now() + interval '2 seconds', current_position = greatest(0, coalesce(p_position, current_position)), state_updated_at = now(), updated_at = now(), state_version = state_version + 1 where id = p_room_id returning * into v_room;
    else
      update public.watch_rooms set current_position = greatest(0, coalesce(p_position, current_position)), resume_at = case when playback_state = 'playing' then now() else null end, state_updated_at = now(), updated_at = now(), state_version = state_version + 1 where id = p_room_id returning * into v_room;
    end if;
  elsif p_action = 'play' then
    select count(*), bool_and(is_ready), bool_or(is_buffering) into v_count, v_all_ready, v_any_buffering from public.watch_room_participants where room_id = p_room_id;
    if v_count < 2 or not coalesce(v_all_ready, false) or coalesce(v_any_buffering, false) then raise exception 'both_participants_must_be_ready' using errcode = 'P0001'; end if;
    update public.watch_rooms set playback_state = 'playing', resume_after_buffering = false, resume_at = now() + interval '2 seconds', current_position = greatest(0, coalesce(p_position, current_position)), state_updated_at = now(), updated_at = now(), state_version = state_version + 1 where id = p_room_id returning * into v_room;
  elsif p_action = 'pause' then
    update public.watch_rooms set playback_state = 'paused', resume_after_buffering = false, resume_at = null, current_position = greatest(0, coalesce(p_position, current_position)), state_updated_at = now(), updated_at = now(), state_version = state_version + 1 where id = p_room_id returning * into v_room;
  elsif p_action = 'seek' then
    update public.watch_rooms set current_position = greatest(0, coalesce(p_position, current_position)), resume_at = case when playback_state = 'playing' then now() else null end, state_updated_at = now(), updated_at = now(), state_version = state_version + 1 where id = p_room_id returning * into v_room;
  elsif p_action = 'rate' then
    if p_rate is null or p_rate < 0.25 or p_rate > 2 then raise exception 'invalid_playback_rate' using errcode = '22023'; end if;
    update public.watch_rooms set playback_rate = p_rate, current_position = greatest(0, coalesce(p_position, current_position)), resume_at = case when playback_state = 'playing' then now() else null end, state_updated_at = now(), updated_at = now(), state_version = state_version + 1 where id = p_room_id returning * into v_room;
  elsif p_action = 'video' then
    if p_video_id !~ '^[A-Za-z0-9_-]{11}$' then raise exception 'invalid_video_id' using errcode = '22023'; end if;
    update public.watch_room_participants set is_ready = false, is_buffering = false where room_id = p_room_id;
    update public.watch_rooms set current_video_id = p_video_id, current_position = 0, playback_state = 'loading', playback_rate = 1, resume_after_buffering = false, resume_at = null, state_updated_at = now(), updated_at = now(), state_version = state_version + 1 where id = p_room_id returning * into v_room;
  elsif p_action = 'ended' then
    update public.watch_rooms set playback_state = 'ended', current_position = greatest(0, coalesce(p_position, current_position)), resume_after_buffering = false, resume_at = null, state_updated_at = now(), updated_at = now(), state_version = state_version + 1 where id = p_room_id returning * into v_room;
  elsif p_action = 'setting' then
    if p_video_id is null or jsonb_typeof(p_video_id::jsonb) <> 'object' then raise exception 'invalid_setting' using errcode = '22023'; end if;
    update public.watch_rooms set host_controls_only = coalesce((p_video_id::jsonb->>'host_controls_only')::boolean, host_controls_only), allow_guest_video_change = coalesce((p_video_id::jsonb->>'allow_guest_video_change')::boolean, allow_guest_video_change), updated_at = now(), state_version = state_version + 1 where id = p_room_id returning * into v_room;
  end if;
  insert into public.watch_room_events(id, room_id, actor_id, action, state_version) values(p_event_id, p_room_id, v_user, p_action, v_room.state_version) on conflict (id) do nothing;
  return to_jsonb(v_room);
end; $$;

create or replace function public.send_watch_room_message(p_room_id uuid, p_content text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user uuid := auth.uid();
  v_name text;
  v_content text := trim(coalesce(p_content, ''));
  v_bucket timestamptz := date_trunc('minute', now());
  v_count integer;
  v_message public.watch_room_messages;
begin
  if v_user is null then raise exception 'guest_session_required' using errcode = '28000'; end if;
  if char_length(v_content) < 1 or char_length(v_content) > 500 then raise exception 'invalid_message' using errcode = '22023'; end if;
  if not exists(select 1 from public.watch_rooms where id = p_room_id and expires_at > now()) then raise exception 'room_expired' using errcode = 'P0002'; end if;
  select display_name into v_name from public.watch_room_participants where room_id = p_room_id and user_id = v_user;
  if v_name is null then raise exception 'room_membership_required' using errcode = '42501'; end if;
  delete from public.watch_room_message_limits where user_id = v_user and bucket_start < now() - interval '3 hours';
  insert into public.watch_room_message_limits(user_id, bucket_start, message_count) values(v_user, v_bucket, 1)
    on conflict (user_id, bucket_start) do update set message_count = public.watch_room_message_limits.message_count + 1
    returning message_count into v_count;
  if v_count > 30 then return jsonb_build_object('error', 'rate_limited'); end if;
  insert into public.watch_room_messages(room_id, sender_id, display_name, content)
    values(p_room_id, v_user, v_name, v_content) returning * into v_message;
  return to_jsonb(v_message);
end; $$;

create or replace function public.leave_watch_room(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user uuid := auth.uid();
  v_role text;
begin
  if v_user is null then raise exception 'guest_session_required' using errcode = '28000'; end if;
  select role into v_role from public.watch_room_participants where room_id = p_room_id and user_id = v_user;
  if v_role is null then raise exception 'room_membership_required' using errcode = '42501'; end if;
  if v_role = 'host' then
    delete from public.watch_rooms where id = p_room_id;
    return jsonb_build_object('closed', true);
  end if;
  delete from public.watch_room_participants where room_id = p_room_id and user_id = v_user;
  update public.watch_rooms set playback_state = 'paused', resume_after_buffering = false, resume_at = null, state_version = state_version + 1, state_updated_at = now(), updated_at = now() where id = p_room_id;
  return jsonb_build_object('closed', false);
end; $$;

revoke all on function public.create_watch_room(text,text) from public;
revoke all on function public.join_watch_room(text,text) from public;
revoke all on function public.watch_room_control(uuid,uuid,text,double precision,double precision,text) from public;
revoke all on function public.send_watch_room_message(uuid,text) from public;
revoke all on function public.leave_watch_room(uuid) from public;
grant execute on function public.create_watch_room(text,text) to authenticated;
grant execute on function public.join_watch_room(text,text) to authenticated;
grant execute on function public.watch_room_control(uuid,uuid,text,double precision,double precision,text) to authenticated;
grant execute on function public.send_watch_room_message(uuid,text) to authenticated;
grant execute on function public.leave_watch_room(uuid) to authenticated;
grant select on public.watch_rooms, public.watch_room_participants, public.watch_room_messages to authenticated;
grant delete on public.watch_room_messages to authenticated;
