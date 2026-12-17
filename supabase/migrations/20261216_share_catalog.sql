create schema if not exists private;

create table private.catalog_editors (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table private.catalog_editors enable row level security;
revoke all on private.catalog_editors from public, anon, authenticated;

create function public.can_edit_catalog()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.catalog_editors where user_id = auth.uid()
  );
$$;

revoke all on function public.can_edit_catalog() from public, anon, authenticated;
grant execute on function public.can_edit_catalog() to authenticated;

alter table public.books
  add column editorial_key text unique,
  add constraint books_title_length check (char_length(btrim(title)) between 1 and 140),
  add constraint books_author_length check (char_length(btrim(author)) between 1 and 100),
  add constraint books_cover_path check (
    cover_image is null or (
      split_part(cover_image, '/', 1) = id::text
      and split_part(cover_image, '/', 2) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp)$'
      and array_length(string_to_array(cover_image, '/'), 1) = 2
    )
  );

-- Preserve the existing books and give editorial recommendations stable references.
update public.books set editorial_key = 'dune'
where id = (select id from public.books where title = 'Dune' and author = 'Frank Herbert' order by created_at, id limit 1);

update public.books set editorial_key = 'la-casa-de-bernarda-alba'
where id = (select id from public.books where title = 'La casa de Bernarda Alba' and author = 'Federico García Lorca' order by created_at, id limit 1);

revoke all on public.books from public, anon, authenticated;
grant select on public.books to anon, authenticated;
grant insert (id, title, author, genre, tone, sample_rating, featured, cover_image) on public.books to authenticated;
grant update (title, author, genre, tone, sample_rating, featured, cover_image) on public.books to authenticated;

create policy books_editor_insert on public.books
  for insert to authenticated with check ((select public.can_edit_catalog()));

create policy books_editor_update on public.books
  for update to authenticated using ((select public.can_edit_catalog()))
  with check ((select public.can_edit_catalog()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-covers', 'book-covers', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy book_covers_editor_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'book-covers'
    and (select public.can_edit_catalog())
    and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp)$'
  );
