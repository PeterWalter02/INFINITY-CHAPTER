begin;

-- Some projects already have this table and associations. Adopt them in place.
create table if not exists public.book_genres (
  book_id uuid not null,
  genre_id text not null,
  primary key (book_id, genre_id)
);

alter table public.book_genres
  alter column book_id set not null,
  alter column genre_id set not null;

-- Normalize only the two association FKs, independent of their existing names.
-- An association is removed with a book; an assigned genre cannot be deleted.
do $$
declare
  fk record;
begin
  for fk in
    select conname from pg_constraint
    where conrelid = 'public.book_genres'::regclass and contype = 'f'
      and ((confrelid = 'public.books'::regclass and conkey = array[
        (select attnum from pg_attribute where attrelid = conrelid and attname = 'book_id')
      ]) or (confrelid = 'public.genres'::regclass and conkey = array[
        (select attnum from pg_attribute where attrelid = conrelid and attname = 'genre_id')
      ]))
  loop
    execute format('alter table public.book_genres drop constraint %I', fk.conname);
  end loop;
end $$;

alter table public.book_genres
  add constraint book_genres_book_id_fkey foreign key (book_id) references public.books (id) on delete cascade,
  add constraint book_genres_genre_id_fkey foreign key (genre_id) references public.genres (id) on update cascade on delete restrict;

-- Fail without modifying data if an existing installation contains duplicate pairs.
create unique index if not exists book_genres_pair_idx on public.book_genres (book_id, genre_id);
create index if not exists book_genres_genre_book_idx on public.book_genres (genre_id, book_id);

alter table public.book_genres enable row level security;
revoke all on public.book_genres from public, anon, authenticated;
grant select on public.book_genres to anon, authenticated;
grant insert (book_id, genre_id), update (book_id, genre_id), delete on public.book_genres to authenticated;

create policy catalog_book_genres_read on public.book_genres for select to anon, authenticated using (true);
create policy catalog_book_genres_insert on public.book_genres for insert to authenticated
  with check ((select public.can_edit_catalog()));
create policy catalog_book_genres_update on public.book_genres for update to authenticated
  using ((select public.can_edit_catalog())) with check ((select public.can_edit_catalog()));
create policy catalog_book_genres_delete on public.book_genres for delete to authenticated
  using ((select public.can_edit_catalog()));

-- Constrain legacy permissive policies too, without removing them.
create policy catalog_book_genres_insert_guard on public.book_genres as restrictive for insert to authenticated
  with check ((select public.can_edit_catalog()));
create policy catalog_book_genres_update_guard on public.book_genres as restrictive for update to authenticated
  using ((select public.can_edit_catalog())) with check ((select public.can_edit_catalog()));
create policy catalog_book_genres_delete_guard on public.book_genres as restrictive for delete to authenticated
  using ((select public.can_edit_catalog()));

-- Preserve the actual list installed in Supabase (it can differ from the original migration).
do $$
declare
  allowed_icons text;
begin
  select pg_get_expr(conbin, conrelid) into strict allowed_icons from pg_constraint
  where conrelid = 'public.genres'::regclass and conname = 'genres_icon_check' and contype = 'c';
  alter table public.genres drop constraint genres_icon_check;
  execute format('alter table public.genres add constraint genres_icon_check check ((%s) or icon in (%L, %L, %L, %L))',
    allowed_icons, 'comedia', 'teatral', 'poetico', 'rainbow');
end $$;

insert into public.genres (id, name, icon, tone, default_cover_tone)
values ('lgbtiq', 'LGBTIQ+', 'rainbow', 'lilac', 'violet')
on conflict (id) do update set icon = excluded.icon;

-- A single transaction for the book and its relations, under the caller's existing grants and RLS.
create function public.save_catalog_book(p_id uuid, p_is_new boolean, p_values jsonb, p_genres text[])
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  entry public.books;
  saved public.books;
  requested text[];
begin
  if not public.can_edit_catalog() then
    raise exception 'Catalog editor permission required' using errcode = '42501';
  end if;

  entry := jsonb_populate_record(null::public.books, p_values);
  if p_is_new then
    insert into public.books (id, title, author, genre, tone, featured, synopsis, isbn, publisher,
      publication_year, page_count, language, rating, rating_source_url, reading_links, cover_image)
    values (p_id, entry.title, entry.author, entry.genre, entry.tone, entry.featured, entry.synopsis, entry.isbn,
      entry.publisher, entry.publication_year, entry.page_count, entry.language, entry.rating,
      entry.rating_source_url, entry.reading_links, entry.cover_image)
    returning * into strict saved;
  else
    update public.books as book set
      title = entry.title, author = entry.author, genre = entry.genre, tone = entry.tone, featured = entry.featured,
      synopsis = entry.synopsis, isbn = entry.isbn, publisher = entry.publisher, publication_year = entry.publication_year,
      page_count = entry.page_count, language = entry.language, rating = entry.rating, rating_source_url = entry.rating_source_url,
      reading_links = entry.reading_links,
      cover_image = case when p_values ? 'cover_image' then entry.cover_image else book.cover_image end
    where book.id = p_id
    returning book.* into strict saved;
  end if;

  if p_genres is not null then
    requested := array(select distinct item from unnest(p_genres) as ids(item) where item <> saved.genre);
    delete from public.book_genres where book_id = p_id and genre_id <> all(requested);
    insert into public.book_genres (book_id, genre_id)
    select p_id, item from unnest(requested) as ids(item)
    on conflict (book_id, genre_id) do nothing;
  end if;

  return to_jsonb(saved) || jsonb_build_object('book_genres', coalesce((
    select jsonb_agg(jsonb_build_object('genre_id', genre_id) order by genre_id)
    from public.book_genres where book_id = p_id
  ), '[]'::jsonb));
end;
$$;

revoke all on function public.save_catalog_book(uuid, boolean, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.save_catalog_book(uuid, boolean, jsonb, text[]) to authenticated;
notify pgrst, 'reload schema';

commit;
