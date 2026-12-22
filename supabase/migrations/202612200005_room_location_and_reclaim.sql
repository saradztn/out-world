-- Reclaim abandoned guest seats and add explicit, room-scoped location sharing.

create table if not exists public.watch_room_locations (
  room_id uuid not null,
  user_id uuid not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_m double precision check (accuracy_m is null or accuracy_m between 0 and 50000),
  updated_at timestamptz not null default now(),
  primary key (room_id, user_id),
  foreign key (room_id, user_id) references public.watch_room_participants(room_id, user_id) on delete cascade
);

alter table public.watch_room_locations enable row level security;
drop policy if exists "watch locations members read" on public.watch_room_locations;
create policy "watch locations members read" on public.watch_room_locations
  for select to authenticated using (public.is_watch_room_member(room_id));
grant select on public.watch_room_locations to authenticated;
revoke insert, update, delete on public.watch_room_locations from anon, authenticated;

create or replace function public.set_watch_room_location(
  p_room_id uuid,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_m double precision default null
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user uuid := auth.uid();
  v_location public.watch_room_locations;
begin
  if v_user is null then raise exception 'guest_session_required' using errcode = '28000'; end if;
  if p_latitude is null or p_longitude is null or p_latitude not between -90 and 90 or p_longitude not between -180 and 180
    or (p_accuracy_m is not null and (p_accuracy_m < 0 or p_accuracy_m > 50000)) then
    raise exception 'invalid_location' using errcode = '22023';
  end if;
  if not exists (select 1 from public.watch_rooms where id = p_room_id and expires_at > now()) then
    raise exception 'room_not_found_or_expired' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.watch_room_participants where room_id = p_room_id and user_id = v_user) then
    raise exception 'room_membership_required' using errcode = '42501';
  end if;
  insert into public.watch_room_locations(room_id, user_id, latitude, longitude, accuracy_m, updated_at)
    values (p_room_id, v_user, p_latitude, p_longitude, p_accuracy_m, now())
    on conflict (room_id, user_id) do update set latitude = excluded.latitude, longitude = excluded.longitude,
      accuracy_m = excluded.accuracy_m, updated_at = now()
    returning * into v_location;
  return to_jsonb(v_location);
end; $$;

create or replace function public.delete_watch_room_location(p_room_id uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'guest_session_required' using errcode = '28000'; end if;
  if not exists (select 1 from public.watch_room_participants where room_id = p_room_id and user_id = v_user) then
    raise exception 'room_membership_required' using errcode = '42501';
  end if;
  delete from public.watch_room_locations where room_id = p_room_id and user_id = v_user;
  return true;
end; $$;

create or replace function public.touch_watch_room_participant(p_room_id uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'guest_session_required' using errcode = '28000'; end if;
  update public.watch_room_participants set last_seen_at = now()
    where room_id = p_room_id and user_id = v_user
      and exists (select 1 from public.watch_rooms where id = p_room_id and expires_at > now());
  return found;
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
  -- A guest seat is reusable after the heartbeat lease expires; active guests keep their seat.
  delete from public.watch_room_participants
    where room_id = v_room.id and role = 'guest' and last_seen_at < now() - interval '3 minutes';
  select count(*) into v_count from public.watch_room_participants where room_id = v_room.id;
  if v_count >= 2 then raise exception 'room_full' using errcode = 'P0001'; end if;
  insert into public.watch_room_participants(room_id, user_id, display_name, role)
    values(v_room.id, v_user, v_name, 'guest');
  return to_jsonb(v_room);
end; $$;

revoke all on function public.set_watch_room_location(uuid,double precision,double precision,double precision) from public;
revoke all on function public.delete_watch_room_location(uuid) from public;
revoke all on function public.touch_watch_room_participant(uuid) from public;
grant execute on function public.set_watch_room_location(uuid,double precision,double precision,double precision) to authenticated;
grant execute on function public.delete_watch_room_location(uuid) to authenticated;
grant execute on function public.touch_watch_room_participant(uuid) to authenticated;
grant execute on function public.join_watch_room(text,text) to authenticated;
