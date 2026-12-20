begin;

alter table public.books
  add column isbn text constraint books_isbn_format check (isbn ~ '^(978|979)[0-9]{10}$'),
  add column publisher text check (char_length(btrim(publisher)) between 1 and 200),
  add column publication_year integer check (publication_year between 1 and 9999),
  add column page_count integer check (page_count between 1 and 1000000),
  add column language text check (char_length(btrim(language)) between 1 and 60);

-- Existing books have no ISBN. Keep NULL for unknown editions and enforce uniqueness under concurrent writes.
create unique index books_isbn_unique on public.books (isbn) where isbn is not null;

grant insert (isbn, publisher, publication_year, page_count, language) on public.books to authenticated;
grant update (isbn, publisher, publication_year, page_count, language) on public.books to authenticated;

commit;
