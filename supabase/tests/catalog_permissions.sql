-- Run as the database owner. The accounts, book and Storage metadata are rolled back.
begin;

insert into auth.users (id) values
  ('a0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000002');

insert into private.catalog_editors (user_id)
values ('a0000000-0000-4000-8000-000000000001');

set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000001';

do $$
declare
  book_id constant uuid := 'b0000000-0000-4000-8000-000000000001';
  cover constant text := book_id::text || '/c0000000-0000-4000-8000-000000000001.png';
begin
  if not public.can_edit_catalog() then raise exception 'An editor was denied'; end if;
  insert into public.genres (id, name, icon, tone, default_cover_tone)
    values ('genero-prueba', 'Género de prueba', 'book', 'slate', 'ink');
  update public.genres set name = 'Género actualizado' where id = 'genero-prueba';
  if not found then raise exception 'An editor could not rename a genre'; end if;
  insert into storage.objects (bucket_id, name) values ('book-covers', cover);
  insert into public.books (id, title, author, genre, tone, cover_image, synopsis, rating, reading_links, isbn, publisher, publication_year, page_count, language)
    values (book_id, 'Libro de prueba', 'Autoría de prueba', 'genero-prueba', 'sage', cover, 'Sinopsis de prueba.', 4.25,
      '{"kindle":"https://www.amazon.es/s?i=digital-text&k=libro"}', '9780000000002', 'Editorial de prueba', 2025, 245, 'spa');
  begin
    insert into public.books (title, author, genre, isbn) values ('Duplicado', 'Prueba', 'genero-prueba', '9780000000002');
    raise exception 'A duplicate ISBN was accepted';
  exception when unique_violation then null;
  end;
  begin
    update public.books set isbn = '' where id = book_id;
    raise exception 'A blank ISBN was accepted instead of NULL';
  exception when check_violation then null;
  end;
  insert into public.books (id, title, author, genre) values
    ('b0000000-0000-4000-8000-000000000011', 'Sin ISBN 1', 'Prueba', 'genero-prueba'),
    ('b0000000-0000-4000-8000-000000000012', 'Sin ISBN 2', 'Prueba', 'genero-prueba');
  delete from public.books where id in ('b0000000-0000-4000-8000-000000000011', 'b0000000-0000-4000-8000-000000000012');
  begin
    update public.books set genre = 'inexistente' where id = book_id;
    raise exception 'A missing genre was accepted';
  exception when foreign_key_violation then null;
  end;
  begin
    delete from public.genres where id = 'genero-prueba';
    raise exception 'A genre with books was deleted';
  exception when foreign_key_violation then null;
  end;
  update public.books set featured = true, rating = null, page_count = 246,
    rating_source_url = 'https://www.goodreads.com/book/show/5907?from_search=true',
    reading_links = '{"fnac":"https://www.fnac.es/a1234","kindle":"https://www.amazon.es/s?i=digital-text&k=libro"}'
    where id = book_id;
  if not found then raise exception 'An editor could not update a book'; end if;
  update public.books set rating = 4.25, rating_source_url = 'https://openlibrary.org/works/OL1W',
    reading_links = reading_links || '{"goodreads":"https://www.goodreads.com/book/show/5907"}'::jsonb where id = book_id;
  if not exists (select 1 from public.books where id = book_id and rating = 4.25
    and rating_source_url = 'https://openlibrary.org/works/OL1W'
    and reading_links->>'goodreads' = 'https://www.goodreads.com/book/show/5907' and reading_links ? 'kindle') then
    raise exception 'A Goodreads link could not be stored separately from the rating source';
  end if;
  begin
    update public.books set reading_links = '{"goodreads":"https://www.goodreads.com.example.test/book/show/1"}' where id = book_id;
    raise exception 'An invalid Goodreads domain was accepted';
  exception when check_violation then null;
  end;
  update public.books set rating = null, rating_source_url = 'https://www.goodreads.com/book/show/5907?from_search=true' where id = book_id;
  begin
    update public.books set rating = 5.01 where id = book_id;
    raise exception 'A rating above 5 was accepted';
  exception when check_violation then null;
  end;
  begin
    update public.books set rating_source_url = 'javascript:alert(1)' where id = book_id;
    raise exception 'A non-HTTPS rating source was accepted';
  exception when check_violation then null;
  end;
  begin
    update public.books set reading_links = '{"fnac":"https://www.fnac.es.example.test/book"}' where id = book_id;
    raise exception 'A reading link with a mismatched storefront was accepted';
  exception when check_violation then null;
  end;
end;
$$;

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000002';

do $$
begin
  if public.can_edit_catalog() then raise exception 'A non-editor was authorized'; end if;
  update public.books set synopsis = 'Cambio no autorizado', rating = 1, reading_links = '{}' where id = 'b0000000-0000-4000-8000-000000000001';
  if found then raise exception 'A non-editor could update a book'; end if;
  delete from public.books where id = 'b0000000-0000-4000-8000-000000000001';
  if found then raise exception 'A non-editor could delete a book'; end if;
  begin
    insert into public.books (title, author, genre) values ('No autorizado', 'Prueba', 'fantasia');
    raise exception 'A non-editor could add a book';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name)
      values ('book-covers', 'b0000000-0000-4000-8000-000000000001/c0000000-0000-4000-8000-000000000002.png');
    raise exception 'A non-editor could upload a cover';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.genres (id, name, icon, tone, default_cover_tone)
      values ('genero-no-autorizado', 'Sin permiso', 'book', 'slate', 'ink');
    raise exception 'A non-editor could add a genre';
  exception when insufficient_privilege then null;
  end;
  update public.genres set name = 'Cambio no autorizado' where id = 'genero-prueba';
  if found then raise exception 'A non-editor could update a genre'; end if;
  delete from public.genres where id = 'genero-prueba';
  if found then raise exception 'A non-editor could delete a genre'; end if;
end;
$$;

set local role anon;
reset request.jwt.claim.sub;

do $$
begin
  if not exists (select 1 from public.books where id = 'b0000000-0000-4000-8000-000000000001' and featured
    and synopsis = 'Sinopsis de prueba.' and rating is null
    and isbn = '9780000000002' and publisher = 'Editorial de prueba' and publication_year = 2025 and page_count = 246 and language = 'spa'
    and rating_source_url = 'https://www.goodreads.com/book/show/5907?from_search=true'
    and reading_links->>'fnac' = 'https://www.fnac.es/a1234' and reading_links ? 'kindle') then
    raise exception 'The saved public book details were not visible to anonymous readers';
  end if;
  if not exists (select 1 from public.genres where id = 'genero-prueba' and name = 'Género actualizado') then
    raise exception 'The saved genre was not visible to anonymous readers';
  end if;
  begin
    insert into public.books (title, author, genre) values ('Anónimo', 'Prueba', 'fantasia');
    raise exception 'An anonymous reader could add a book';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.books where id = 'b0000000-0000-4000-8000-000000000001';
    raise exception 'An anonymous reader had delete privileges';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000001';

do $$
declare
  book_id constant uuid := 'b0000000-0000-4000-8000-000000000001';
  deleted_id uuid;
begin
  update public.books set rating = 4.25, rating_source_url = null, reading_links = '{}' where id = book_id;
  if not exists (select 1 from public.books where id = book_id and rating = 4.25
    and rating_source_url is null and reading_links = '{}'::jsonb) then
    raise exception 'An editor could not clear the saved links';
  end if;
  delete from public.books where id = book_id returning id into deleted_id;
  if deleted_id is distinct from book_id then raise exception 'An editor could not delete a book'; end if;
end;
$$;

set local role anon;
reset request.jwt.claim.sub;

do $$
begin
  if exists (select 1 from public.books where id = 'b0000000-0000-4000-8000-000000000001') then
    raise exception 'A deleted book was still visible to anonymous readers';
  end if;
end;
$$;

rollback;
