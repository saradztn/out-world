-- OUR WORLD: two identities (Raouf and Asia) with Supabase Auth and row-level security.
-- Run with Supabase CLI or paste into the SQL editor. Identity claiming is restricted by database.
create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  persona_id text not null unique check (persona_id in ('raouf', 'asia') or persona_id like 'pending:%'),
  display_name text not null check (char_length(display_name) between 1 and 60),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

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

create or replace function public.is_our_world_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.members m where m.user_id = auth.uid() and m.is_admin);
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

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.members(user_id) on delete cascade,
  birthday_day smallint check (birthday_day between 1 and 31),
  birthday_month smallint check (birthday_month between 1 and 12),
  birthday_year smallint check (birthday_year between 1900 and 2100),
  location_label text check (location_label is null or char_length(location_label) <= 120),
  profile_data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  check ((birthday_day is null and birthday_month is null) or (birthday_day is not null and birthday_month is not null))
);

create table if not exists public.personality_profiles (
  id uuid primary key default gen_random_uuid(),
  persona_id text not null unique check (persona_id = 'asia'),
  personality_data jsonb not null default '{}'::jsonb,
  communication_style text not null default '',
  favorite_phrases text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.members(user_id) on delete cascade,
  title text not null default 'محادثة جديدة' check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists conversations_owner_updated_idx on public.conversations(owner_id, updated_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_type text not null check (sender_type in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 24000),
  is_partial boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id, created_at asc);

create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.members(user_id) on delete cascade,
  visibility text not null default 'private' check (visibility = 'private'),
  category text not null default 'general' check (char_length(category) between 1 and 40),
  title text not null check (char_length(title) between 1 and 140),
  content text not null check (char_length(content) between 1 and 4000),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists memories_owner_updated_idx on public.memories(owner_id, updated_at desc);
create index if not exists memories_owner_enabled_idx on public.memories(owner_id, enabled) where enabled = true;

create table if not exists public.shared_memories (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.members(user_id) on delete cascade,
  title text not null check (char_length(title) between 1 and 140),
  content text not null check (char_length(content) between 1 and 4000),
  approved_by uuid[] not null default '{}',
  disabled_by uuid[] not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'approved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(approved_by) <= 2),
  check (cardinality(disabled_by) <= 2)
);
create index if not exists shared_memories_status_created_idx on public.shared_memories(status, created_at desc);

create table if not exists public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.members(user_id) on delete cascade,
  storage_path text not null unique,
  album text not null default 'بدون ألبوم' check (char_length(album) between 1 and 80),
  description text not null default '' check (char_length(description) <= 600),
  created_at timestamptz not null default now()
);
create index if not exists gallery_owner_created_idx on public.gallery_items(owner_id, created_at desc);

create table if not exists public.saved_letters (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.members(user_id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  content text not null check (char_length(content) between 1 and 12000),
  visibility text not null default 'private' check (visibility in ('private', 'shared')),
  share_status text not null default 'private' check (share_status in ('private', 'pending', 'approved')),
  consented_by uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(consented_by) <= 2),
  check ((visibility = 'private' and share_status = 'private') or (visibility = 'shared' and share_status in ('pending', 'approved')))
);
create index if not exists letters_owner_updated_idx on public.saved_letters(owner_id, updated_at desc);

create table if not exists public.user_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.members(user_id) on delete cascade,
  theme text not null default 'rose-dream' check (theme in ('rose-dream','galaxy','midnight','sakura','dark-luxury','ocean','minimal-light','sunset','aurora')),
  mode text not null default 'light' check (mode in ('light','dark')),
  language text not null default 'ar' check (language in ('ar','en')),
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.members(user_id) on delete cascade,
  provider text not null check (provider in ('groq','gemini')),
  slot text not null check (slot in ('groq_1','gemini_1','gemini_2','gemini_3','groq_2')),
  model text not null,
  status text not null check (status in ('success','failed','partial','skipped')),
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  error_code text check (error_code is null or char_length(error_code) <= 60),
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_owner_created_idx on public.ai_usage_logs(owner_id, created_at desc);
create index if not exists ai_usage_provider_created_idx on public.ai_usage_logs(provider, created_at desc);

create table if not exists public.writing_examples (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.members(user_id) on delete cascade,
  sample text not null check (char_length(sample) between 12 and 1200),
  consented boolean not null default false check (consented = true),
  created_at timestamptz not null default now()
);
create index if not exists writing_examples_owner_created_idx on public.writing_examples(owner_id, created_at desc);

create table if not exists public.rate_limits (
  user_id uuid not null references public.members(user_id) on delete cascade,
  bucket text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (user_id, bucket)
);

create or replace function public.consume_user_rate_limit(p_bucket text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_window timestamptz;
  v_hits integer;
begin
  if v_user is null or not public.is_our_world_member() then
    return false;
  end if;
  if p_bucket not in ('chat', 'gallery_upload', 'write') or p_limit < 1 or p_limit > 120 or p_window_seconds < 1 or p_window_seconds > 86400 then
    return false;
  end if;
  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limits(user_id, bucket, window_start, hits)
  values (v_user, p_bucket, v_window, 1)
  on conflict (user_id, bucket) do update
    set window_start = excluded.window_start,
        hits = case when public.rate_limits.window_start = excluded.window_start then public.rate_limits.hits + 1 else 1 end
  returning hits into v_hits;
  return v_hits <= p_limit;
end;
$$;

create or replace function public.approve_shared_memory(p_memory_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_creator uuid;
  v_approved uuid[];
begin
  if v_user is null or not public.is_our_world_member() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  select created_by, approved_by into v_creator, v_approved
  from public.shared_memories where id = p_memory_id for update;
  if v_creator is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_creator = v_user then
    raise exception 'creator_cannot_approve' using errcode = '42501';
  end if;
  if v_user = any(v_approved) then
    return cardinality(v_approved) >= 2;
  end if;
  v_approved := array_append(v_approved, v_user);
  update public.shared_memories
    set approved_by = v_approved,
        status = case when cardinality(v_approved) >= 2 then 'approved' else 'pending' end,
        updated_at = now()
    where id = p_memory_id;
  return cardinality(v_approved) >= 2;
end;
$$;

create or replace function public.set_shared_memory_enabled(p_memory_id uuid, p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_disabled uuid[];
  v_status text;
begin
  if v_user is null or not public.is_our_world_member() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  select disabled_by, status into v_disabled, v_status
  from public.shared_memories where id = p_memory_id for update;
  if v_status is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_status <> 'approved' then
    raise exception 'not_approved' using errcode = '42501';
  end if;
  if p_enabled then
    v_disabled := array_remove(v_disabled, v_user);
  elsif not (v_user = any(v_disabled)) then
    v_disabled := array_append(v_disabled, v_user);
  end if;
  update public.shared_memories set disabled_by = v_disabled, updated_at = now() where id = p_memory_id;
  return not (v_user = any(v_disabled));
end;
$$;

create or replace function public.approve_shared_letter(p_letter_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_owner uuid;
  v_consented uuid[];
begin
  if v_user is null or not public.is_our_world_member() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  select owner_id, consented_by into v_owner, v_consented
  from public.saved_letters where id = p_letter_id and visibility = 'shared' for update;
  if v_owner is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_owner = v_user then
    raise exception 'creator_cannot_approve' using errcode = '42501';
  end if;
  if v_user = any(v_consented) then
    return cardinality(v_consented) >= 2;
  end if;
  v_consented := array_append(v_consented, v_user);
  update public.saved_letters
    set consented_by = v_consented,
        share_status = case when cardinality(v_consented) >= 2 then 'approved' else 'pending' end,
        updated_at = now()
    where id = p_letter_id;
  return cardinality(v_consented) >= 2;
end;
$$;

-- Updated-at triggers.
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles for each row execute function public.set_updated_at();
drop trigger if exists personality_profiles_set_updated_at on public.personality_profiles;
create trigger personality_profiles_set_updated_at before update on public.personality_profiles for each row execute function public.set_updated_at();
drop trigger if exists conversations_set_updated_at on public.conversations;
create trigger conversations_set_updated_at before update on public.conversations for each row execute function public.set_updated_at();
drop trigger if exists memories_set_updated_at on public.memories;
create trigger memories_set_updated_at before update on public.memories for each row execute function public.set_updated_at();
drop trigger if exists shared_memories_set_updated_at on public.shared_memories;
create trigger shared_memories_set_updated_at before update on public.shared_memories for each row execute function public.set_updated_at();
drop trigger if exists letters_set_updated_at on public.saved_letters;
create trigger letters_set_updated_at before update on public.saved_letters for each row execute function public.set_updated_at();
drop trigger if exists preferences_set_updated_at on public.user_preferences;
create trigger preferences_set_updated_at before update on public.user_preferences for each row execute function public.set_updated_at();

-- RLS is enabled on every application table (including the internal rate bucket).
alter table public.members enable row level security;
alter table public.profiles enable row level security;
alter table public.personality_profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.memories enable row level security;
alter table public.shared_memories enable row level security;
alter table public.gallery_items enable row level security;
alter table public.saved_letters enable row level security;
alter table public.user_preferences enable row level security;
alter table public.ai_usage_logs enable row level security;
alter table public.writing_examples enable row level security;
alter table public.rate_limits enable row level security;

create policy "members can read their own membership" on public.members for select to authenticated using (user_id = auth.uid());
create policy "members can read own profile" on public.profiles for select to authenticated using (user_id = auth.uid());
create policy "members can create own profile" on public.profiles for insert to authenticated with check (user_id = auth.uid() and public.is_our_world_member());
create policy "members can update own profile" on public.profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "members can read Asia communication profile" on public.personality_profiles for select to authenticated using (public.is_our_world_member());
create policy "admins can update communication profile" on public.personality_profiles for update to authenticated using (public.is_our_world_admin()) with check (public.is_our_world_admin());

create policy "members own conversations" on public.conversations for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.is_our_world_member());
create policy "read own conversation messages" on public.messages for select to authenticated using (
  exists (select 1 from public.conversations c where c.id = conversation_id and c.owner_id = auth.uid())
);
create policy "send only own user messages" on public.messages for insert to authenticated with check (
  sender_type = 'user' and exists (select 1 from public.conversations c where c.id = conversation_id and c.owner_id = auth.uid())
);
create policy "delete own conversation messages" on public.messages for delete to authenticated using (
  exists (select 1 from public.conversations c where c.id = conversation_id and c.owner_id = auth.uid())
);

create policy "private memories belong to one member" on public.memories for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid() and visibility = 'private');
create policy "members can view shared memory consent requests" on public.shared_memories for select to authenticated using (public.is_our_world_member());
create policy "create a shared memory with creator consent" on public.shared_memories for insert to authenticated with check (
  created_by = auth.uid() and approved_by = array[auth.uid()]::uuid[] and status = 'pending' and public.is_our_world_member()
);
create policy "creator can edit a pending shared memory" on public.shared_memories for update to authenticated
using (created_by = auth.uid() and status = 'pending' and approved_by = array[auth.uid()]::uuid[])
with check (created_by = auth.uid() and status = 'pending' and approved_by = array[auth.uid()]::uuid[]);
create policy "creator can delete a shared memory" on public.shared_memories for delete to authenticated using (created_by = auth.uid());

create policy "members own gallery metadata" on public.gallery_items for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.is_our_world_member());

create policy "read own or shared letters" on public.saved_letters for select to authenticated using (
  owner_id = auth.uid() or (visibility = 'shared' and public.is_our_world_member())
);
create policy "write own letters" on public.saved_letters for insert to authenticated with check (
  owner_id = auth.uid() and public.is_our_world_member() and (
    (visibility = 'private' and share_status = 'private' and consented_by = array[auth.uid()]::uuid[]) or
    (visibility = 'shared' and share_status = 'pending' and consented_by = array[auth.uid()]::uuid[])
  )
);
create policy "update own letters" on public.saved_letters for update to authenticated using (owner_id = auth.uid()) with check (
  owner_id = auth.uid() and (
    (visibility = 'private' and share_status = 'private' and consented_by = array[auth.uid()]::uuid[]) or
    (visibility = 'shared' and share_status = 'pending' and consented_by = array[auth.uid()]::uuid[])
  )
);
create policy "delete own letters" on public.saved_letters for delete to authenticated using (owner_id = auth.uid());

create policy "read own preferences" on public.user_preferences for select to authenticated using (user_id = auth.uid());
create policy "insert own preferences" on public.user_preferences for insert to authenticated with check (user_id = auth.uid() and public.is_our_world_member());
create policy "update own preferences" on public.user_preferences for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "read own AI usage" on public.ai_usage_logs for select to authenticated using (owner_id = auth.uid());
create policy "read own opted-in writing examples" on public.writing_examples for select to authenticated using (owner_id = auth.uid());
create policy "add an opted-in writing example" on public.writing_examples for insert to authenticated with check (owner_id = auth.uid() and consented = true and public.is_our_world_member());
create policy "delete own writing example" on public.writing_examples for delete to authenticated using (owner_id = auth.uid());
-- rate_limits deliberately has no authenticated table policy; only the safe RPC can touch it.

-- Public Data API grants remain least-privilege; privileged writes (AI replies and usage) use a server-only secret.
grant select on public.members to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, update on public.personality_profiles to authenticated;
grant select, insert, update, delete on public.conversations to authenticated;
grant select, insert, delete on public.messages to authenticated;
grant select, insert, update, delete on public.memories to authenticated;
grant select, insert, update, delete on public.shared_memories to authenticated;
grant select, insert, update, delete on public.gallery_items to authenticated;
grant select, insert, update, delete on public.saved_letters to authenticated;
grant select, insert, update on public.user_preferences to authenticated;
grant select on public.ai_usage_logs to authenticated;
grant select, insert, delete on public.writing_examples to authenticated;
revoke all on public.rate_limits from anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.is_our_world_member() from public, anon;
revoke all on function public.is_our_world_admin() from public, anon;
revoke all on function public.claim_member_persona(text) from public, anon, authenticated;
revoke all on function public.consume_user_rate_limit(text, integer, integer) from public, anon;
revoke all on function public.approve_shared_memory(uuid) from public, anon;
revoke all on function public.set_shared_memory_enabled(uuid, boolean) from public, anon;
revoke all on function public.approve_shared_letter(uuid) from public, anon;
grant execute on function public.is_our_world_member() to authenticated;
grant execute on function public.is_our_world_admin() to authenticated;
grant execute on function public.claim_member_persona(text) to authenticated;
grant execute on function public.consume_user_rate_limit(text, integer, integer) to authenticated;
grant execute on function public.approve_shared_memory(uuid) to authenticated;
grant execute on function public.set_shared_memory_enabled(uuid, boolean) to authenticated;
grant execute on function public.approve_shared_letter(uuid) to authenticated;

-- Personality style is intentionally non-sensitive; personal facts live in per-user profiles.
insert into public.personality_profiles (persona_id, personality_data, communication_style, favorite_phrases)
values (
  'asia',
  '{"name":"آسيا","dialect":"Algerian Darija","emoji_level":"low-to-medium","humor":"light, playful, context-sensitive","short_replies":"often when the moment calls for it","disclosure":"an AI simulation inspired by a writing style; never claim to be the real person","safety":"no explicit sexual content or sexual roleplay; never invent memories"}'::jsonb,
  'دارجة جزائرية طبيعية، خفيفة ومتبدلة حسب السياق؛ تجاوب على نفس الفكرة، مرات باختصار ومرات بتفصيل كي يحتاج الأمر. بلا فصحى افتراضية، بلا مقدمات رسمية، وبلا تكرار التعبيرات المميزة. ما تدّعيش أنك آسيا الحقيقية، وما تخترعش ذكريات.',
  array['مبوقل','منحرفي']::text[]
)
on conflict (persona_id) do nothing;

-- Private Storage buckets. Objects use a first path segment equal to the member UUID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('private-gallery', 'private-gallery', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif']),
  ('private-uploads', 'private-uploads', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "read only own private gallery objects" on storage.objects for select to authenticated using (
  bucket_id = 'private-gallery' and (storage.foldername(name))[1] = auth.uid()::text and public.is_our_world_member()
);
create policy "upload to own private gallery folder" on storage.objects for insert to authenticated with check (
  bucket_id = 'private-gallery' and (storage.foldername(name))[1] = auth.uid()::text and public.is_our_world_member()
);
create policy "delete own private gallery objects" on storage.objects for delete to authenticated using (
  bucket_id = 'private-gallery' and (storage.foldername(name))[1] = auth.uid()::text and public.is_our_world_member()
);
create policy "read only own private upload objects" on storage.objects for select to authenticated using (
  bucket_id = 'private-uploads' and (storage.foldername(name))[1] = auth.uid()::text and public.is_our_world_member()
);
create policy "upload to own private upload folder" on storage.objects for insert to authenticated with check (
  bucket_id = 'private-uploads' and (storage.foldername(name))[1] = auth.uid()::text and public.is_our_world_member()
);
create policy "delete own private upload objects" on storage.objects for delete to authenticated using (
  bucket_id = 'private-uploads' and (storage.foldername(name))[1] = auth.uid()::text and public.is_our_world_member()
);
