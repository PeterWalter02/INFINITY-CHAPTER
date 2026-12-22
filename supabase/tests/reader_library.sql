-- Run as the database owner; the fixtures are intentionally rolled back.
begin;

insert into auth.users (id) values ('a0000000-0000-4000-8000-000000000001'), ('a0000000-0000-4000-8000-000000000002');
insert into private.catalog_editors (user_id) values ('a0000000-0000-4000-8000-000000000002');
insert into public.books (id, title, author, genre) values
  ('b0000000-0000-4000-8000-000000000001', 'Libro de biblioteca', 'Autoría de prueba', 'fantasia'),
  ('b0000000-0000-4000-8000-000000000002', 'Otro libro', 'Autoría de prueba', 'fantasia');

set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000001';

do $$
declare
  owner_id constant uuid := 'a0000000-0000-4000-8000-000000000001';
  other_id constant uuid := 'a0000000-0000-4000-8000-000000000002';
  book constant uuid := 'b0000000-0000-4000-8000-000000000001';
  other_book constant uuid := 'b0000000-0000-4000-8000-000000000002';
begin
  insert into public.reader_library (user_id, book_id) values (owner_id, book);
  update public.reader_library set status = 'reading' where book_id = book;
  if not found then raise exception 'Could not move own book'; end if;
  insert into public.reader_library (user_id, book_id, status) values (owner_id, book, 'to-read')
    on conflict (user_id, book_id) do nothing;
  if not exists (select from public.reader_library where book_id = book and status = 'reading')
    then raise exception 'Saving the book again reset its status'; end if;
  update public.reader_library set status = 'read', rating = 4, review = 'Muy buena lectura' where book_id = book;
  if not found or not exists (
    select from public.reader_library where book_id = book and rating = 4 and reviewed_at is not null
  ) then raise exception 'Could not save a rating and review'; end if;
  begin
    update public.reader_library set rating = 6 where book_id = book;
    raise exception 'An out-of-range rating was accepted';
  exception when check_violation then null;
  end;
  begin
    update public.reader_library set review = '   ' where book_id = book;
    raise exception 'A blank review was accepted';
  exception when check_violation then null;
  end;
  update public.reader_library set status = 'reading' where book_id = book;
  if exists (select from public.reader_library
    where book_id = book and (rating is not null or review is not null or reviewed_at is not null))
    then raise exception 'Leaving the read shelf kept a review'; end if;
  update public.reader_library set rating = 5, review = 'Otra reseña' where book_id = book;
  if exists (select from public.reader_library
    where book_id = book and (rating is not null or review is not null))
    then raise exception 'A review was stored outside the read shelf'; end if;
  begin
    insert into public.reader_library (user_id, book_id) values (other_id, book);
    raise exception 'Could add a book to another account';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.reader_library set status = 'invalid' where book_id = book;
    raise exception 'An invalid status was accepted';
  exception when check_violation then null;
  end;
  insert into public.reader_library (user_id, book_id) values (owner_id, other_book);
  delete from public.reader_library where book_id = other_book;
  if not found or not exists (select from public.books where id = other_book)
    then raise exception 'Removing from a library affected the public book'; end if;
end;
$$;

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000002';

do $$
begin
  if exists (select from public.reader_library) then raise exception 'An editor could see someone else''s library'; end if;
  update public.reader_library set status = 'read';
  if found then raise exception 'An editor could edit someone else''s library'; end if;
  delete from public.reader_library;
  if found then raise exception 'An editor could delete someone else''s entries'; end if;
  delete from public.books where id = 'b0000000-0000-4000-8000-000000000001';
  if not found then raise exception 'The public book could not be deleted'; end if;
end;
$$;

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000001';
do $$
begin
  if exists (select from public.reader_library) then raise exception 'A deleted book remained on a shelf'; end if;
  if has_table_privilege('anon', 'public.reader_library', 'select') then raise exception 'Anonymous library access'; end if;
  if has_column_privilege('anon', 'public.reader_library', 'review', 'select') then raise exception 'Anonymous review access'; end if;
end;
$$;

rollback;
