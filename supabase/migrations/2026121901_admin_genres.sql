create table public.genres (
  id text primary key check (char_length(id) between 1 and 40 and id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  icon text not null check (icon in ('sparkles', 'heart', 'key', 'orbit', 'waves', 'bolt', 'moon', 'sun', 'arch', 'leaf', 'book')),
  tone text not null check (tone in ('sage', 'rose', 'slate', 'lilac', 'blue', 'sand', 'wine', 'sunshine', 'clay', 'mint')),
  default_cover_tone text not null check (default_cover_tone in ('sage', 'forest', 'coral', 'ink', 'violet', 'ocean', 'amber', 'burgundy', 'gold', 'sepia', 'teal')),
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.genres enable row level security;
revoke all on public.genres from public, anon, authenticated;
grant select on public.genres to anon, authenticated;
grant insert (id, name, icon, tone, default_cover_tone) on public.genres to authenticated;
grant update (name, icon, tone, default_cover_tone) on public.genres to authenticated;
grant delete on public.genres to authenticated;

create policy genres_public_read on public.genres
  for select using (true);

create policy genres_editor_insert on public.genres
  for insert to authenticated with check ((select public.can_edit_catalog()));

create policy genres_editor_update on public.genres
  for update to authenticated using ((select public.can_edit_catalog()))
  with check ((select public.can_edit_catalog()));

create policy genres_editor_delete on public.genres
  for delete to authenticated using ((select public.can_edit_catalog()));

insert into public.genres (id, name, icon, tone, default_cover_tone)
values
  ('fantasia', 'Fantasía', 'sparkles', 'sage', 'sage'),
  ('romance', 'Romance', 'heart', 'rose', 'coral'),
  ('misterio', 'Misterio', 'key', 'slate', 'ink'),
  ('ciencia-ficcion', 'Ciencia ficción', 'orbit', 'lilac', 'violet'),
  ('drama', 'Drama', 'waves', 'blue', 'ocean'),
  ('thriller', 'Thriller', 'bolt', 'sand', 'amber'),
  ('terror', 'Terror', 'moon', 'wine', 'burgundy'),
  ('juvenil', 'Juvenil', 'sun', 'sunshine', 'gold'),
  ('historica', 'Novela histórica', 'arch', 'clay', 'sepia'),
  ('no-ficcion', 'No ficción', 'leaf', 'mint', 'teal')
on conflict (id) do nothing;

do $$
declare
  genre_check text;
begin
  select conname into genre_check
  from pg_constraint
  where conrelid = 'public.books'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%genre%';
  if genre_check is not null then
    execute format('alter table public.books drop constraint %I', genre_check);
  end if;
end $$;

alter table public.books
  add constraint books_genre_fkey foreign key (genre) references public.genres (id)
  on update cascade on delete restrict;

create index if not exists books_genre_idx on public.books (genre);
