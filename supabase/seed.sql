-- Catálogo inicial. Conserva los libros que ya estén registrados.
insert into public.books (title, author, genre, tone, featured, editorial_key, synopsis, rating, rating_source_url, reading_links)
select seed.title, seed.author, seed.genre, seed.tone, seed.featured, seed.editorial_key, seed.synopsis, seed.rating,
  'https://www.goodreads.com/book/show/' || seed.goodreads_id,
  jsonb_build_object(
    'fnac', 'https://www.fnac.es/SearchResult/ResultList.aspx?Search=' || seed.query,
    'casa_del_libro', 'https://www.casadellibro.com/libros?q=' || seed.query,
    'amazon', 'https://www.amazon.es/s?i=stripbooks&k=' || seed.query,
    'kindle', 'https://www.amazon.es/s?i=digital-text&k=' || seed.query
  )
from (values
  ('El hobbit', 'J. R. R. Tolkien', 'fantasia', 'sage', true, null, 4.30, '5907', 'El+hobbit+Tolkien', 'Bilbo Bolsón prefiere las comodidades de su hogar, pero una visita de Gandalf lo pone rumbo a la Montaña Solitaria junto a un grupo de enanos. Allí les espera Smaug, el dragón que custodia el tesoro que quieren recuperar.'),
  ('Orgullo y prejuicio', 'Jane Austen', 'romance', 'coral', true, null, 4.30, '1885', 'Orgullo+y+prejuicio+Jane+Austen', 'Cuando el reservado señor Darcy entra en el círculo de los Bennet, Elizabeth se hace muy pronto una opinión de él. Los encuentros y malentendidos que siguen ponen a prueba sus primeras impresiones y revelan cuánto pesa la posición social en el amor.'),
  ('El sabueso de los Baskerville', 'Arthur Conan Doyle', 'misterio', 'ink', true, null, 4.13, '8921', 'El+sabueso+de+los+Baskerville+Conan+Doyle', 'Una muerte en el páramo de Dartmoor reaviva la leyenda de un perro espectral que persigue a los Baskerville. Sherlock Holmes y el doctor Watson investigan qué hay detrás de la maldición antes de que el nuevo heredero corra la misma suerte.'),
  ('Dune', 'Frank Herbert', 'ciencia-ficcion', 'violet', true, 'dune', 4.29, '44767458', 'Dune+Frank+Herbert', 'Paul Atreides llega con su familia a Arrakis, un planeta desértico del que depende el comercio de la especia. Una lucha por su control lo obliga a buscar aliados entre los habitantes del desierto y a reconsiderar el futuro que otros han trazado para él.'),
  ('La casa de Bernarda Alba', 'Federico García Lorca', 'drama', 'ocean', true, 'la-casa-de-bernarda-alba', 3.91, '22995.La_casa_de_Bernarda_Alba', 'La+casa+de+Bernarda+Alba+Garcia+Lorca', 'Tras la muerte de su segundo marido, Bernarda Alba impone a sus hijas un luto de ocho años. Encerradas bajo su autoridad, ellas deben elegir entre la obediencia y el deseo de decidir por sí mismas.'),
  ('La chica del tren', 'Paula Hawkins', 'thriller', 'amber', false, null, 3.96, '22557272', 'La+chica+del+tren+Paula+Hawkins', 'Cada día, desde el tren, Rachel observa a una pareja y se inventa una vida para ella. Cuando algo altera esa rutina y una mujer desaparece, Rachel se involucra en la investigación sin poder fiarse del todo de sus propios recuerdos.'),
  ('Drácula', 'Bram Stoker', 'terror', 'burgundy', false, null, 4.03, '17245', 'Dracula+Bram+Stoker', 'El joven abogado Jonathan Harker viaja a Transilvania para cerrar un trato con el conde Drácula. Lo que descubre en su castillo es el comienzo de una amenaza que llegará a Inglaterra y que varias personas intentarán detener dejando constancia de lo sucedido en cartas y diarios.'),
  ('Los juegos del hambre', 'Suzanne Collins', 'juvenil', 'gold', false, null, 4.36, '2767052', 'Los+juegos+del+hambre+Suzanne+Collins', 'En Panem, el Capitolio obliga a cada distrito a enviar a dos jóvenes a una competición televisada a muerte. Katniss Everdeen se ofrece para ocupar el lugar de su hermana y descubre que, en la arena, sobrevivir también depende de la historia que el público crea sobre ella.'),
  ('Los pilares de la Tierra', 'Ken Follett', 'historica', 'sepia', false, null, 4.35, '5043', 'Los+pilares+de+la+Tierra+Ken+Follett', 'La construcción de una catedral en Kingsbridge reúne a artesanos, clérigos y nobles en la Inglaterra medieval. A lo largo de los años, sus ambiciones y rivalidades deciden cuánto podrá avanzar una obra que exige el esfuerzo de toda una comunidad.'),
  ('El infinito en un junco', 'Irene Vallejo', 'no-ficcion', 'teal', false, null, 4.23, '51554723-el-infinito-en-un-junco', 'El+infinito+en+un+junco+Irene+Vallejo', 'Irene Vallejo recorre la historia de los libros en el mundo antiguo. Entre rutas comerciales, bibliotecas y cambios de soporte, el ensayo rescata a quienes escribieron, copiaron y protegieron los textos que han llegado hasta hoy.')
) as seed(title, author, genre, tone, featured, editorial_key, rating, goodreads_id, query, synopsis)
where not exists (
  select 1
  from public.books book
  where book.title = seed.title and book.author = seed.author
) on conflict (editorial_key) do nothing;
