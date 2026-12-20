create function private.is_book_https_url(value text)
returns boolean language sql immutable strict set search_path = ''
as $$
  select char_length(value) <= 2048
    and value ~ '^https://[a-zA-Z0-9][a-zA-Z0-9.-]*[.][a-zA-Z]{2,}([/?#].*)?$'
    and value !~ '[[:space:][:cntrl:]]'
    and strpos(value, chr(92)) = 0;
$$;

create function private.valid_book_reading_links(links jsonb)
returns boolean language plpgsql immutable strict set search_path = ''
as $$
declare
  link record;
  url text;
  domain_pattern text;
begin
  if jsonb_typeof(links) <> 'object' then return false; end if;
  for link in select * from jsonb_each(links) loop
    domain_pattern := case link.key
      when 'fnac' then 'fnac[.]es'
      when 'casa_del_libro' then 'casadellibro[.]com'
      when 'amazon' then 'amazon[.]es'
      when 'kindle' then 'amazon[.]es'
    end;
    if domain_pattern is null or jsonb_typeof(link.value) <> 'string' then return false; end if;
    url := link.value #>> '{}';
    if not private.is_book_https_url(url) or url !~* ('^https://(www[.])?' || domain_pattern || '([/?#]|$)') then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

alter table public.books
  add column synopsis text check (synopsis is null or char_length(btrim(synopsis)) between 1 and 2500),
  add column rating numeric(3,2) check (rating between 1 and 5),
  add column rating_source_url text check (rating_source_url is null or (rating is not null and private.is_book_https_url(rating_source_url))),
  add column reading_links jsonb not null default '{}'::jsonb check (private.valid_book_reading_links(reading_links));

grant insert (synopsis, rating, rating_source_url, reading_links) on public.books to authenticated;
grant update (synopsis, rating, rating_source_url, reading_links) on public.books to authenticated;

-- Preserve the existing RLS policies and historical sample_rating values.
-- Snapshot of public Goodreads ratings, with original Spanish synopses.
-- Enrich only books already present; this migration does not restore deleted titles.
with details(title, author, rating, goodreads_id, query, synopsis) as (values
  ('El hobbit', 'J. R. R. Tolkien', 4.30, '5907', 'El+hobbit+Tolkien', 'Bilbo Bolsón prefiere las comodidades de su hogar, pero una visita de Gandalf lo pone rumbo a la Montaña Solitaria junto a un grupo de enanos. Allí les espera Smaug, el dragón que custodia el tesoro que quieren recuperar.'),
  ('Orgullo y prejuicio', 'Jane Austen', 4.30, '1885', 'Orgullo+y+prejuicio+Jane+Austen', 'Cuando el reservado señor Darcy entra en el círculo de los Bennet, Elizabeth se hace muy pronto una opinión de él. Los encuentros y malentendidos que siguen ponen a prueba sus primeras impresiones y revelan cuánto pesa la posición social en el amor.'),
  ('El sabueso de los Baskerville', 'Arthur Conan Doyle', 4.13, '8921', 'El+sabueso+de+los+Baskerville+Conan+Doyle', 'Una muerte en el páramo de Dartmoor reaviva la leyenda de un perro espectral que persigue a los Baskerville. Sherlock Holmes y el doctor Watson investigan qué hay detrás de la maldición antes de que el nuevo heredero corra la misma suerte.'),
  ('Dune', 'Frank Herbert', 4.29, '44767458', 'Dune+Frank+Herbert', 'Paul Atreides llega con su familia a Arrakis, un planeta desértico del que depende el comercio de la especia. Una lucha por su control lo obliga a buscar aliados entre los habitantes del desierto y a reconsiderar el futuro que otros han trazado para él.'),
  ('La casa de Bernarda Alba', 'Federico García Lorca', 3.91, '22995.La_casa_de_Bernarda_Alba', 'La+casa+de+Bernarda+Alba+Garcia+Lorca', 'Tras la muerte de su segundo marido, Bernarda Alba impone a sus hijas un luto de ocho años. Encerradas bajo su autoridad, ellas deben elegir entre la obediencia y el deseo de decidir por sí mismas.'),
  ('La chica del tren', 'Paula Hawkins', 3.96, '22557272', 'La+chica+del+tren+Paula+Hawkins', 'Cada día, desde el tren, Rachel observa a una pareja y se inventa una vida para ella. Cuando algo altera esa rutina y una mujer desaparece, Rachel se involucra en la investigación sin poder fiarse del todo de sus propios recuerdos.'),
  ('Drácula', 'Bram Stoker', 4.03, '17245', 'Dracula+Bram+Stoker', 'El joven abogado Jonathan Harker viaja a Transilvania para cerrar un trato con el conde Drácula. Lo que descubre en su castillo es el comienzo de una amenaza que llegará a Inglaterra y que varias personas intentarán detener dejando constancia de lo sucedido en cartas y diarios.'),
  ('Los juegos del hambre', 'Suzanne Collins', 4.36, '2767052', 'Los+juegos+del+hambre+Suzanne+Collins', 'En Panem, el Capitolio obliga a cada distrito a enviar a dos jóvenes a una competición televisada a muerte. Katniss Everdeen se ofrece para ocupar el lugar de su hermana y descubre que, en la arena, sobrevivir también depende de la historia que el público crea sobre ella.'),
  ('Los pilares de la Tierra', 'Ken Follett', 4.35, '5043', 'Los+pilares+de+la+Tierra+Ken+Follett', 'La construcción de una catedral en Kingsbridge reúne a artesanos, clérigos y nobles en la Inglaterra medieval. A lo largo de los años, sus ambiciones y rivalidades deciden cuánto podrá avanzar una obra que exige el esfuerzo de toda una comunidad.'),
  ('El infinito en un junco', 'Irene Vallejo', 4.23, '51554723-el-infinito-en-un-junco', 'El+infinito+en+un+junco+Irene+Vallejo', 'Irene Vallejo recorre la historia de los libros en el mundo antiguo. Entre rutas comerciales, bibliotecas y cambios de soporte, el ensayo rescata a quienes escribieron, copiaron y protegieron los textos que han llegado hasta hoy.')
)
update public.books b
set synopsis = coalesce(b.synopsis, d.synopsis),
    rating_source_url = case when b.rating is null then 'https://www.goodreads.com/book/show/' || d.goodreads_id else b.rating_source_url end,
    rating = coalesce(b.rating, d.rating),
    reading_links = case when b.reading_links = '{}'::jsonb then jsonb_build_object(
      'fnac', 'https://www.fnac.es/SearchResult/ResultList.aspx?Search=' || d.query,
      'casa_del_libro', 'https://www.casadellibro.com/libros?q=' || d.query,
      'amazon', 'https://www.amazon.es/s?i=stripbooks&k=' || d.query,
      'kindle', 'https://www.amazon.es/s?i=digital-text&k=' || d.query
    ) else b.reading_links end
from details d
where b.title = d.title and b.author = d.author;
