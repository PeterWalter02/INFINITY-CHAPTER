-- Run as database owner after migrating. All writes below are rolled back.
begin;

insert into auth.users (id) values
  ('a0000000-0000-4000-8000-000000000031'), ('a0000000-0000-4000-8000-000000000032');
insert into private.catalog_editors (user_id) values ('a0000000-0000-4000-8000-000000000031');

set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000031';

do $$
declare
  target public.books;
  fixture_id constant uuid := 'b0000000-0000-4000-8000-000000000033';
  result jsonb;
begin
  perform public.save_catalog_release(fixture_id, true,
    '{"title":"Ficha de prueba de novedades","author":"Autoría de prueba","genre":"ciencia-ficcion","tone":"violet","featured":false,"reading_links":{},"release_date":"2026-12-02","subgenre":"Nota de prueba"}', null);
  select * into strict target from public.books where id = fixture_id;
  if target.release_date is distinct from date '2026-12-02' or target.subgenre is distinct from 'Nota de prueba' then
    raise exception 'Creating a book did not save its release fields';
  end if;

  result := public.save_catalog_release(target.id, false, to_jsonb(target) ||
    '{"title":"Ficha editada","genre":"aventuras","subgenre":"Manga de aventuras","release_date":"2026-12-15"}', array['ciencia-ficcion']);
  if result->>'release_date' is distinct from '2026-12-15' or result->>'subgenre' is distinct from 'Manga de aventuras'
    or result->>'genre' is distinct from 'aventuras' or result->'book_genres' is distinct from '[{"genre_id":"ciencia-ficcion"}]'::jsonb then
    raise exception 'An edit lost the release data or genre associations';
  end if;

  begin
    perform public.save_catalog_release(target.id, false, to_jsonb(target) || '{"subgenre":" "}', array[]::text[]);
    raise exception 'An invalid subgenre was accepted';
  exception when check_violation then null;
  end;
  if (select title from public.books where id = target.id) is distinct from 'Ficha editada' then
    raise exception 'A rejected release edit left partial changes';
  end if;

  result := public.save_catalog_release(target.id, false, result || '{"release_date":null}', null);
  if result->>'release_date' is not null or result->>'subgenre' is distinct from 'Manga de aventuras' then
    raise exception 'Clearing the date should remove the release while keeping the book editable';
  end if;
end $$;

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000032';
do $$
begin
  begin
    perform public.save_catalog_release('b0000000-0000-4000-8000-000000000033', false, '{}', null);
    raise exception 'A reader could edit a release';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role anon;
do $$
begin
  if not exists (select 1 from public.books where id = 'b0000000-0000-4000-8000-000000000033' and title = 'Ficha editada' and genre = 'aventuras') then
    raise exception 'The published catalog does not reflect the edit';
  end if;
  begin
    perform public.save_catalog_release(null, false, '{}', null);
    raise exception 'An anonymous reader could execute the release write RPC';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
