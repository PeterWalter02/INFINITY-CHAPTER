begin;

create temporary table atlas_genre_seed (
  id text primary key,
  name text not null unique
) on commit drop;

insert into atlas_genre_seed values
  ('manga', 'Manga'),
  ('novela-grafica', 'Novela gráfica'),
  ('comedia-romantica', 'Comedia romántica'),
  ('crimen-real', 'Crimen real'),
  ('divulgacion-cientifica', 'Divulgación científica'),
  ('ensayo', 'Ensayo'),
  ('espionaje', 'Espionaje'),
  ('espionaje-historico', 'Espionaje histórico'),
  ('fantasia-epica', 'Fantasía épica'),
  ('fantasia-metaficcional', 'Fantasía metaficcional'),
  ('fantasia-romantica', 'Fantasía romántica'),
  ('ficcion-contemporanea', 'Ficción contemporánea'),
  ('ficcion-historica', 'Ficción histórica'),
  ('ficcion-historica-romana', 'Ficción histórica romana'),
  ('ficcion-psicologica', 'Ficción psicológica'),
  ('folk-horror', 'Folk horror'),
  ('historia-del-arte', 'Historia del arte'),
  ('litrpg', 'LitRPG'),
  ('memorias', 'Memorias'),
  ('misterio-familiar', 'Misterio familiar'),
  ('misterio-historico', 'Misterio histórico'),
  ('mitologia', 'Mitología'),
  ('narrativa-contemporanea', 'Narrativa contemporánea'),
  ('neurociencia', 'Neurociencia'),
  ('novela-historica-romana', 'Novela histórica romana'),
  ('novela-negra', 'Novela negra'),
  ('poesia-contemporanea', 'Poesía contemporánea'),
  ('romance-historico', 'Romance histórico'),
  ('romantasy', 'Romantasy'),
  ('romantasy-gotico', 'Romantasy gótico'),
  ('romantasy-mitologico', 'Romantasy mitológico'),
  ('saga-familiar', 'Saga familiar'),
  ('slasher', 'Slasher'),
  ('teatro-contemporaneo', 'Teatro contemporáneo'),
  ('terror-gotico', 'Terror gótico'),
  ('terror-sobrenatural', 'Terror sobrenatural'),
  ('thriller-atmosferico', 'Thriller atmosférico'),
  ('thriller-psicologico', 'Thriller psicológico');

-- The registry in data/promoted-genres.ts uses these IDs for both emoji and palette.
-- Widen the existing constraints rather than replacing their deployed palettes.
do $$
declare
  allowed_ids text[] := array(select id from atlas_genre_seed order by id);
  rule record;
  existing_check text;
begin
  for rule in
    select * from (values
      ('public.genres'::regclass, 'genres_icon_check', 'icon'),
      ('public.genres'::regclass, 'genres_tone_check', 'tone'),
      ('public.genres'::regclass, 'genres_default_cover_tone_check', 'default_cover_tone'),
      ('public.books'::regclass, 'books_tone_check', 'tone')
    ) as rules(target_table, constraint_name, column_name)
  loop
    select pg_get_expr(conbin, conrelid) into strict existing_check
    from pg_constraint where conrelid = rule.target_table and conname = rule.constraint_name and contype = 'c';
    execute format('alter table %s drop constraint %I', rule.target_table, rule.constraint_name);
    execute format('alter table %s add constraint %I check ((%s) or %I = any (%L::text[]))',
      rule.target_table, rule.constraint_name, existing_check, rule.column_name, allowed_ids);
  end loop;
end $$;

insert into public.genres (id, name, icon, tone, default_cover_tone)
select id, name, id, id, id from atlas_genre_seed
on conflict (id) do nothing;

-- Convert known labels into catalog relations, preserving other editorial notes.
create temporary table atlas_book_updates on commit drop as
select book.id, book.genre as former_genre, seed.id as new_genre
from public.books as book
join atlas_genre_seed as seed on regexp_replace(
  translate(lower(btrim(book.subgenre)), 'áéíóúüñ', 'aeiouun'), '[[:space:]]+', '-', 'g'
) = seed.id;

update public.books as book set genre = changes.new_genre, subgenre = null
from atlas_book_updates as changes where book.id = changes.id;

delete from public.book_genres as relation using atlas_book_updates as changes
where relation.book_id = changes.id and relation.genre_id = changes.new_genre;

insert into public.book_genres (book_id, genre_id)
select id, former_genre from atlas_book_updates where former_genre <> new_genre
on conflict (book_id, genre_id) do nothing;

notify pgrst, 'reload schema';
commit;
