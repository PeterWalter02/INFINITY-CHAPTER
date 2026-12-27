-- Run as the database owner; the fixtures are intentionally rolled back.
begin;

insert into auth.users (id) values
  ('a0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000002'),
  ('a0000000-0000-4000-8000-000000000003'),
  ('a0000000-0000-4000-8000-000000000004');

insert into public.books (id, title, author, genre) values
  ('b0000000-0000-4000-8000-000000000001', 'Coincidencia 1', 'Autora A', 'fantasia'),
  ('b0000000-0000-4000-8000-000000000002', 'Mismo autor', 'Autora A', 'fantasia'),
  ('b0000000-0000-4000-8000-000000000003', 'Coincidencia 3', 'Autora A', 'fantasia'),
  ('b0000000-0000-4000-8000-000000000004', 'Coincidencia 4', 'Autora A', 'fantasia'),
  ('b0000000-0000-4000-8000-000000000005', 'Disgusto', 'Autora A', 'fantasia'),
  ('b0000000-0000-4000-8000-000000000006', 'Favorito similar', 'Autor B', 'misterio'),
  ('b0000000-0000-4000-8000-000000000007', 'Favorito distinto', 'Autor C', 'fantasia'),
  ('b0000000-0000-4000-8000-000000000008', 'Sin valoraciones', 'Autor D', 'drama');

insert into public.reader_library (user_id, book_id, status, rating) values
  ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'read', 5),
  ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'read', 5),
  ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000003', 'read', 4),
  ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000004', 'read', 4),
  ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000005', 'read', 1),
  ('a0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'read', 5),
  ('a0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', 'read', 4),
  ('a0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000003', 'read', 5),
  ('a0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000004', 'read', 4),
  ('a0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000005', 'read', 1),
  ('a0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000006', 'read', 5),
  ('a0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'read', 1),
  ('a0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000002', 'read', 1),
  ('a0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000003', 'read', 2),
  ('a0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000004', 'read', 1),
  ('a0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000005', 'read', 5),
  ('a0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000007', 'read', 5),
  ('a0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001', 'read', 5);

set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000001';

do $$
declare
  result_count integer;
begin
  if not has_function_privilege('authenticated', 'public.recommend_books_for_reader(integer)', 'execute')
    or has_function_privilege('anon', 'public.recommend_books_for_reader(integer)', 'execute')
    or has_function_privilege('public', 'public.recommend_books_for_reader(integer)', 'execute')
    then raise exception 'Recommendation function privileges are too broad'; end if;

  select count(*) into result_count from public.recommend_books_for_reader(8);
  if result_count = 0 then raise exception 'No recommendations were returned'; end if;
  if exists (select 1 from public.recommend_books_for_reader(8) where book_id in (
    'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002',
    'b0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000004',
    'b0000000-0000-4000-8000-000000000005'
  )) then raise exception 'A book from the reader''s own library was recommended'; end if;
  if not exists (select 1 from public.recommend_books_for_reader(8)
    where book_id = 'b0000000-0000-4000-8000-000000000006' and reason = 'similar' and reason_book_id is null)
    then raise exception 'The similar reader''s favourite was not recommended collaboratively'; end if;
  if not exists (select 1 from public.recommend_books_for_reader(8)
    where book_id = 'b0000000-0000-4000-8000-000000000007')
    then raise exception 'Cold-start genre affinity did not fill the remaining slots'; end if;
end;
$$;

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000004';

do $$
begin
  if exists (select 1 from public.recommend_books_for_reader(8) where reason = 'similar')
    then raise exception 'A reader with fewer than 5 ratings got collaborative results'; end if;
  if not exists (select 1 from public.recommend_books_for_reader(8)
    where book_id = 'b0000000-0000-4000-8000-000000000002'
      and reason = 'affinity'
      and reason_book_id = 'b0000000-0000-4000-8000-000000000001')
    then raise exception 'Cold-start recommendations did not use the reader''s own liked book'; end if;
end;
$$;

set local request.jwt.claim.sub = '';

do $$
begin
  begin
    perform * from public.recommend_books_for_reader(8);
    raise exception 'Anonymous access to recommendations was accepted';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;

insert into auth.users (id) values
  ('a0000000-0000-4000-8000-000000000005'),
  ('a0000000-0000-4000-8000-000000000006');

insert into public.books (id, title, author, genre) values
  ('b0000000-0000-4000-8000-000000000009', 'Mismo autor de tres', 'Autor D', 'drama');

insert into public.reader_library (user_id, book_id, status, rating) values
  ('a0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000008', 'read', 3),
  ('a0000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000008', 'read', 2);

set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000005';

do $$
begin
  if not exists (select 1 from public.recommend_books_for_reader(8)
    where book_id = 'b0000000-0000-4000-8000-000000000009'
      and reason = 'affinity'
      and reason_book_id = 'b0000000-0000-4000-8000-000000000008')
    then raise exception 'A 3-star rating did not produce affinity recommendations'; end if;
end;
$$;

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000006';

do $$
begin
  if exists (select 1 from public.recommend_books_for_reader(8)
    where book_id = 'b0000000-0000-4000-8000-000000000009'
      and reason = 'affinity'
      and reason_book_id = 'b0000000-0000-4000-8000-000000000008')
    then raise exception 'A 2-star rating produced affinity recommendations'; end if;
end;
$$;

rollback;
