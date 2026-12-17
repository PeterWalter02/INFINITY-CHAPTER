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
  insert into storage.objects (bucket_id, name) values ('book-covers', cover);
  insert into public.books (id, title, author, genre, tone, cover_image)
    values (book_id, 'Libro de prueba', 'Autoría de prueba', 'fantasia', 'sage', cover);
  update public.books set featured = true where id = book_id;
  if not found then raise exception 'An editor could not update a book'; end if;
end;
$$;

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000002';

do $$
begin
  if public.can_edit_catalog() then raise exception 'A non-editor was authorized'; end if;
  update public.books set title = 'Cambio no autorizado' where id = 'b0000000-0000-4000-8000-000000000001';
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
end;
$$;

set local role anon;
reset request.jwt.claim.sub;

do $$
begin
  if not exists (select 1 from public.books where id = 'b0000000-0000-4000-8000-000000000001' and featured) then
    raise exception 'A saved book was not visible to anonymous readers';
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
