-- Run as database owner after migrating. All fixtures and writes roll back.
begin;

insert into auth.users (id) values
  ('a0000000-0000-4000-8000-000000000011'), ('a0000000-0000-4000-8000-000000000012');
insert into private.catalog_editors (user_id) values ('a0000000-0000-4000-8000-000000000011');

set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000011';

do $$
declare
  id constant uuid := 'b0000000-0000-4000-8000-000000000011';
  cover constant text := id::text || '/c0000000-0000-4000-8000-000000000011.png';
  metadata constant jsonb := '{"title":"Ficha de prueba","author":"Autoría","genre":"romance","tone":"coral","featured":false,"reading_links":{}}';
  result jsonb;
begin
  result := public.save_catalog_book(id, true, metadata || jsonb_build_object('cover_image', cover),
    array['romance', 'lgbtiq', 'misterio', 'lgbtiq']);
  if result->>'genre' <> 'romance' or result->'book_genres' is distinct from '[{"genre_id":"lgbtiq"},{"genre_id":"misterio"}]'::jsonb then
    raise exception 'The primary and deduplicated additional genres were not saved';
  end if;

  begin
    perform public.save_catalog_book(id, false, metadata || '{"title":"No guardar"}', array['no-existe']);
    raise exception 'An invalid additional genre was accepted';
  exception when foreign_key_violation then null;
  end;
  if not exists (select 1 from public.books b where b.id = 'b0000000-0000-4000-8000-000000000011' and b.title = metadata->>'title') then
    raise exception 'An invalid association left a partial update to the book';
  end if;
  result := public.save_catalog_book(id, false, metadata, null);
  if result->>'cover_image' is distinct from cover or jsonb_array_length(result->'book_genres') <> 2 then
    raise exception 'Saving metadata alone lost the cover or associations';
  end if;

  result := public.save_catalog_book(id, false, metadata, array['lgbtiq']);
  if result->'book_genres' is distinct from '[{"genre_id":"lgbtiq"}]'::jsonb then
    raise exception 'An additional genre could not be removed';
  end if;
end $$;

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000012';

do $$
declare
  id constant uuid := 'b0000000-0000-4000-8000-000000000011';
begin
  update public.book_genres set genre_id = 'misterio' where book_id = id;
  if found then raise exception 'A reader could change an association'; end if;
  delete from public.book_genres where book_id = id;
  if found then raise exception 'A reader could delete an association'; end if;
  begin
    insert into public.book_genres (book_id, genre_id) values (id, 'misterio');
    raise exception 'A reader could insert an association';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_catalog_book(id, false, '{}', array[]::text[]);
    raise exception 'A reader could call the write RPC';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role anon;
reset request.jwt.claim.sub;

do $$
declare
  target_book constant uuid := 'b0000000-0000-4000-8000-000000000011';
begin
  if not exists (select 1 from public.books b join public.book_genres bg on bg.book_id = b.id
      join public.genres g on g.id = bg.genre_id
      where b.id = target_book and b.genre = 'romance' and g.id = 'lgbtiq' and g.icon = 'rainbow') then
    raise exception 'Public readers cannot see the book and its genres';
  end if;
  begin
    perform public.save_catalog_book(target_book, false, '{}', array[]::text[]);
    raise exception 'An anonymous reader could call the write RPC';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000011';

do $$
begin
  begin
    delete from public.genres where id = 'lgbtiq';
    raise exception 'A genre assigned as additional was deleted';
  exception when foreign_key_violation then null;
  end;
  delete from public.books where id = 'b0000000-0000-4000-8000-000000000011';
  if exists (select 1 from public.book_genres where book_id = 'b0000000-0000-4000-8000-000000000011') then
    raise exception 'Deleting a book left orphan associations';
  end if;
end $$;

rollback;
