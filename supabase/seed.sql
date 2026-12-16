-- Catálogo inicial. Conserva los libros que ya estén registrados.
insert into public.books (title, author, genre, tone, featured, editorial_key)
select seed.title, seed.author, seed.genre, seed.tone, seed.featured, seed.editorial_key
from (values
  ('El hobbit', 'J. R. R. Tolkien', 'fantasia', 'forest', true, null),
  ('Orgullo y prejuicio', 'Jane Austen', 'romance', 'coral', true, null),
  ('El sabueso de los Baskerville', 'Arthur Conan Doyle', 'misterio', 'ink', true, null),
  ('Dune', 'Frank Herbert', 'ciencia-ficcion', 'violet', true, 'dune'),
  ('La casa de Bernarda Alba', 'Federico García Lorca', 'drama', 'ocean', true, 'la-casa-de-bernarda-alba'),
  ('La chica del tren', 'Paula Hawkins', 'thriller', 'amber', false, null),
  ('Drácula', 'Bram Stoker', 'terror', 'violet', false, null),
  ('Los juegos del hambre', 'Suzanne Collins', 'juvenil', 'coral', false, null),
  ('Los pilares de la Tierra', 'Ken Follett', 'historica', 'ocean', false, null),
  ('El infinito en un junco', 'Irene Vallejo', 'no-ficcion', 'forest', false, null)
) as seed(title, author, genre, tone, featured, editorial_key)
where not exists (
  select 1
  from public.books book
  where book.title = seed.title and book.author = seed.author
) on conflict (editorial_key) do nothing;
