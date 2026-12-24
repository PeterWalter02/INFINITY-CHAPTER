begin;

-- Some deployments have the Infantil migration in Git but not in Supabase.
do $$
declare
  rule record;
  existing_check text;
begin
  for rule in
    select * from (values
      ('public.genres'::regclass, 'genres_icon_check', 'icon', 'rocket'),
      ('public.genres'::regclass, 'genres_tone_check', 'tone', 'lime'),
      ('public.genres'::regclass, 'genres_default_cover_tone_check', 'default_cover_tone', 'lime'),
      ('public.books'::regclass, 'books_tone_check', 'tone', 'lime')
    ) as rules(target_table, constraint_name, column_name, value)
  loop
    select pg_get_expr(conbin, conrelid) into strict existing_check
    from pg_constraint where conrelid = rule.target_table and conname = rule.constraint_name and contype = 'c';
    if position(quote_literal(rule.value) in existing_check) = 0 then
      execute format('alter table %s drop constraint %I', rule.target_table, rule.constraint_name);
      execute format('alter table %s add constraint %I check ((%s) or %I = %L)',
        rule.target_table, rule.constraint_name, existing_check, rule.column_name, rule.value);
    end if;
  end loop;
end $$;

insert into public.genres (id, name, icon, tone, default_cover_tone)
values ('infantil', 'Infantil', 'rocket', 'lime', 'lime')
on conflict (id) do nothing;

-- Limit removal to the previous atlas expansion. These defaults match the
-- former catalog classifications, with three book-specific exceptions below.
create temporary table retired_atlas_genres (id text primary key, previous_genre text not null) on commit drop;
insert into retired_atlas_genres values
  ('novela-grafica', 'romance'),
  ('comedia-romantica', 'romance'),
  ('crimen-real', 'no-ficcion'),
  ('divulgacion-cientifica', 'no-ficcion'),
  ('ensayo', 'no-ficcion'),
  ('espionaje', 'thriller'),
  ('espionaje-historico', 'historica'),
  ('fantasia-epica', 'fantasia'),
  ('fantasia-metaficcional', 'fantasia'),
  ('fantasia-romantica', 'fantasia'),
  ('ficcion-contemporanea', 'k'),
  ('ficcion-historica', 'historica'),
  ('ficcion-historica-romana', 'historica'),
  ('ficcion-psicologica', 'psicologica'),
  ('folk-horror', 'terror'),
  ('historia-del-arte', 'no-ficcion'),
  ('litrpg', 'ciencia-ficcion'),
  ('memorias', 'no-ficcion'),
  ('misterio-familiar', 'k'),
  ('misterio-historico', 'historica'),
  ('mitologia', 'fantasia'),
  ('narrativa-contemporanea', 'k'),
  ('neurociencia', 'no-ficcion'),
  ('novela-historica-romana', 'historica'),
  ('novela-negra', 'misterio'),
  ('poesia-contemporanea', 'poesia'),
  ('romance-historico', 'historica'),
  ('romantasy', 'fantasia'),
  ('romantasy-gotico', 'fantasia'),
  ('romantasy-mitologico', 'fantasia'),
  ('saga-familiar', 'historica'),
  ('slasher', 'terror'),
  ('teatro-contemporaneo', 'teatro'),
  ('terror-gotico', 'terror'),
  ('terror-sobrenatural', 'terror'),
  ('thriller-atmosferico', 'thriller'),
  ('thriller-psicologico', 'thriller');

create temporary table atlas_restored_books on commit drop as
  select b.id, retired.id as removed_genre, g.name as former_label, coalesce(exact.previous_genre, retired.previous_genre) as genre
  from public.books b
  join retired_atlas_genres retired on retired.id = b.genre
  join public.genres g on g.id = retired.id
  left join (values
    ('b501ea70-307c-4e85-ba1a-cabd2614e268'::uuid, 'misterio-historico', 'juvenil'),
    ('6575b8ef-8435-4059-bffb-726577730600'::uuid, 'narrativa-contemporanea', 'drama'),
    ('e8498f2b-ea1d-40cb-81e4-e75047012151'::uuid, 'novela-negra', 'thriller')
  ) as exact(book_id, removed_genre, previous_genre) on exact.book_id = b.id and exact.removed_genre = b.genre;

update public.books b set
  genre = restored.genre,
  subgenre = coalesce(b.subgenre, restored.former_label)
from atlas_restored_books restored where b.id = restored.id and b.genre = restored.removed_genre;

update public.books b set tone = g.default_cover_tone
from public.genres g, retired_atlas_genres retired where b.genre = g.id and b.tone = retired.id;

-- A restored primary relation was created as an additional one by the expansion.
delete from public.book_genres relation using atlas_restored_books restored
where relation.book_id = restored.id and relation.genre_id = restored.genre;

delete from public.book_genres relation using retired_atlas_genres retired
where relation.genre_id = retired.id;

delete from public.genres genre using retired_atlas_genres retired where genre.id = retired.id;

notify pgrst, 'reload schema';
commit;
