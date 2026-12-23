begin;

-- Some databases already propose sage for Fantasy but still reject it on books.
-- Extend their existing palette without recoloring any saved covers.
do $$
declare
  tone_rule text;
begin
  select pg_get_expr(conbin, conrelid) into strict tone_rule
  from pg_constraint where conrelid = 'public.books'::regclass and conname = 'books_tone_check' and contype = 'c';
  if position('''sage''' in tone_rule) = 0 then
    alter table public.books drop constraint books_tone_check;
    execute format('alter table public.books add constraint books_tone_check check ((%s) or tone = %L)', tone_rule, 'sage');
  end if;
end;
$$;

alter table public.books
  add column release_date date check (release_date between date '1000-01-01' and date '9999-12-31'),
  add column subgenre text check (char_length(btrim(subgenre)) between 1 and 60);

create index books_release_date on public.books (release_date desc, id) where release_date is not null;
grant update (release_date, subgenre) on public.books to authenticated;

-- Reuse the existing editor permission check and save book, genres and release fields atomically.
create function public.save_catalog_release(p_id uuid, p_is_new boolean, p_values jsonb, p_genres text[])
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  saved jsonb;
  details public.books;
begin
  saved := public.save_catalog_book(p_id, p_is_new, p_values, p_genres);
  update public.books as book set
    release_date = case when p_values ? 'release_date' then (p_values ->> 'release_date')::date else book.release_date end,
    subgenre = case when p_values ? 'subgenre' then p_values ->> 'subgenre' else book.subgenre end
  where book.id = p_id
  returning book.release_date, book.subgenre into strict details.release_date, details.subgenre;
  return saved || jsonb_build_object('release_date', details.release_date, 'subgenre', details.subgenre);
end;
$$;

revoke all on function public.save_catalog_release(uuid, boolean, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.save_catalog_release(uuid, boolean, jsonb, text[]) to authenticated;

create temporary table release_seed (
  editorial_key text not null,
  isbn text primary key,
  title text not null,
  author text not null,
  genre text not null,
  subgenre text,
  release_date date not null,
  synopsis text not null
) on commit drop;

insert into release_seed values
  ('novedad-los-fuegos-de-diciembre', '9788410466715', 'Los fuegos de Diciembre', 'Brandon Sanderson', 'fantasia', null, '2026-12-10',
    'Hoid relata la historia de Diciembre, una huérfana que crece en una tierra atravesada por ríos de sangre demoníaca. Una experiencia inesperada la lleva a cuestionar el papel que otros han elegido para ella.'),
  ('novedad-fate-rewinder-1', '9791388102622', 'Fate Rewinder n.º 1', 'Fuuta Kimura', 'ciencia-ficcion', 'Manga', '2026-12-02',
    'Los Rebobinadores son agentes de la Policía Espacio-Temporal. Un implante les permite retroceder en el tiempo para investigar muertes trágicas e intentar evitarlas.'),
  ('novedad-el-dia-menos-pensado', '9788408328308', 'El día menos pensado', 'Mónica Carrillo', 'drama', 'Narrativa contemporánea', '2026-11-25',
    'Después de perder al hombre al que amaba, Lucía viaja a Formentera. Volver a la isla de sus recuerdos será también una manera de descubrir quién quiere ser ahora.'),
  ('novedad-las-diez-claves-de-la-realidad', '9788491999348', 'Las diez claves de la realidad', 'Frank Wilczek', 'no-ficcion', 'Divulgación científica', '2026-11-25',
    'El físico y premio Nobel Frank Wilczek reúne diez ideas que ayudan a entender cómo describe el universo la ciencia moderna, pensadas para lectores sin formación especializada.'),
  ('novedad-orgullo-y-prejuicio-novela-grafica', '9791387780487', 'Orgullo y prejuicio (novela gráfica)', 'Ana Oncina', 'romance', 'Novela gráfica', '2026-11-25',
    'Ana Oncina adapta a Jane Austen al cómic. Entre bailes y compromisos, Elizabeth Bennet y el señor Darcy deben reconsiderar la primera impresión que se llevaron el uno del otro.'),
  ('novedad-donde-lloran-los-demonios', '9788423370894', 'Donde lloran los demonios', 'Pedro Martí', 'misterio', 'Novela negra', '2026-11-25',
    'Seis años después de cerrar el caso del Encerrador, César Giralt vuelve a enfrentarse a su pasado cuando aparece el cadáver de una joven en una playa de Calella junto a un código extraño.'),
  ('novedad-mensajes-en-tazas-de-cafe', '9788408326519', 'Mensajes en tazas de café', 'María Martínez', 'romance', null, '2026-11-18',
    'Han pasado dos años desde que Joel perdió a su madre en un atropello. Cuando empieza a hacer planes de nuevo, también empieza a entender qué significa seguir adelante sin olvidar lo que ha perdido.'),
  ('novedad-arte-matrio', '9788449346095', 'Arte Matrio', 'Sara Rubayo', 'no-ficcion', 'Historia del arte', '2026-11-18',
    'Sara Rubayo recorre el patrimonio artístico español desde la prehistoria hasta comienzos del siglo XX. Cuevas, mezquitas, catedrales y retablos sirven para volver a mirar obras y lugares que a menudo damos por conocidos.'),
  ('novedad-las-sombras-del-titanic', '9788414071038', 'Las sombras del Titanic', 'Cécile Roumiguière', 'juvenil', 'Misterio histórico', '2026-11-15',
    'En el París de los años veinte, Catherine sufre visiones relacionadas con el agua. Una sesión de hipnosis revela que sobrevivió al Titanic, pero aún ignora qué le ocurrió la noche del naufragio.'),
  ('novedad-mestra', '9791387596736', 'Mestra', 'Madeline Miller', 'fantasia', 'Mitología', '2026-11-05',
    'Madeline Miller reimagina el mito de Mestra, hija del rey de Tesalia. Poseidón le concede el don de cambiar de forma, un poder que marcará su destino y el de su padre maldito.'),
  ('novedad-la-abadia-sin-ojos', '9788466686884', 'La abadía sin ojos', 'Jordi Wild', 'terror', null, '2026-11-05',
    'Tras un escándalo, el sacerdote Lorenzo es enviado a un monasterio aislado al borde de un precipicio. El retiro que debía servirle para recuperarse pronto se vuelve inquietante.'),
  ('novedad-los-escalones', '9788401036897', 'Los escalones', 'Sylvester Stallone', 'no-ficcion', 'Memorias', '2026-10-08',
    'Sylvester Stallone cuenta cómo llegó al cine y cómo nació Rocky. Los escalones del Museo de Arte de Filadelfia, convertidos en un símbolo por la película, sirven de punto de partida para recordar ese recorrido.');

-- Reuse the ISBN match, or an unambiguous title/author match without ISBN.
with matches as (
  select seed.*, coalesce(
    (select id from public.books where isbn = seed.isbn),
    (select (array_agg(id))[1] from public.books where isbn is null
      and lower(btrim(title)) = lower(seed.title) and lower(btrim(author)) = lower(seed.author) having count(*) = 1)
  ) as book_id
  from release_seed as seed
)
update public.books as book set
  isbn = seed.isbn,
  editorial_key = coalesce(book.editorial_key, seed.editorial_key),
  release_date = seed.release_date,
  subgenre = seed.subgenre,
  synopsis = coalesce(nullif(book.synopsis, ''), seed.synopsis),
  publication_year = coalesce(book.publication_year, extract(year from seed.release_date)::integer)
from matches as seed where book.id = seed.book_id;

insert into public.books (isbn, title, author, genre, tone, featured, editorial_key, synopsis, release_date, subgenre, publication_year, language)
select seed.isbn, seed.title, seed.author, seed.genre, genre.default_cover_tone, false,
  seed.editorial_key, seed.synopsis, seed.release_date, seed.subgenre, extract(year from seed.release_date)::integer, 'Español'
from release_seed as seed join public.genres as genre on genre.id = seed.genre
where not exists (select 1 from public.books as book where book.isbn = seed.isbn);

-- Preserve an editor's primary genre and still list the title under its editorial genre.
insert into public.book_genres (book_id, genre_id)
select book.id, seed.genre from release_seed as seed join public.books as book on book.isbn = seed.isbn
where book.genre <> seed.genre
on conflict (book_id, genre_id) do nothing;

do $$
begin
  if exists (select 1 from release_seed as seed where not exists (select 1 from public.books as book where book.isbn = seed.isbn)) then
    raise exception 'Could not load all 12 editorial releases';
  end if;
end;
$$;

notify pgrst, 'reload schema';
commit;
