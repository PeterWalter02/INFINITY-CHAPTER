create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text,
  avatar_path text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint profiles_username_format check (
    username is null or (char_length(btrim(username)) between 3 and 24 and btrim(username) ~ '^[[:alnum:]_.-]+$'::text)
  ),
  constraint profiles_avatar_path check (
    avatar_path is null or avatar_path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp)$'::text
  )
);

alter table public.profiles enable row level security;

create policy profiles_select_own on public.profiles
  for select to authenticated using (user_id = auth.uid());

create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (
    user_id = auth.uid()
    and (avatar_path is null or split_part(avatar_path, '/', 1) = auth.uid()::text)
  );

create policy profiles_update_own on public.profiles
  for update to authenticated using (user_id = auth.uid()) with check (
    user_id = auth.uid()
    and (avatar_path is null or split_part(avatar_path, '/', 1) = auth.uid()::text)
  );

revoke all on public.profiles from public, anon, authenticated;
grant select, insert, update on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-avatars', 'profile-avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy profile_avatars_insert_own on storage.objects
  for insert to authenticated with check (
    bucket_id = 'profile-avatars'
    and split_part(name, '/', 1) = auth.uid()::text
    and split_part(name, '/', 2) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp)$'
    and array_length(string_to_array(name, '/'), 1) = 2
  );

create policy profile_avatars_update_own on storage.objects
  for update to authenticated using (
    bucket_id = 'profile-avatars' and split_part(name, '/', 1) = auth.uid()::text
  ) with check (
    bucket_id = 'profile-avatars' and split_part(name, '/', 1) = auth.uid()::text
  );

create policy profile_avatars_delete_own on storage.objects
  for delete to authenticated using (
    bucket_id = 'profile-avatars' and split_part(name, '/', 1) = auth.uid()::text
  );
