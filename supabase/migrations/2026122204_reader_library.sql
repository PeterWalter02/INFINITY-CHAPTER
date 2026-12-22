begin;

create table if not exists public.reader_library (
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  status text not null default 'to-read' check (status in ('to-read', 'reading', 'read')),
  primary key (user_id, book_id)
);

create index if not exists reader_library_book_idx on public.reader_library (book_id);
alter table public.reader_library enable row level security;
revoke all on public.reader_library from public, anon, authenticated;
grant select, delete on public.reader_library to authenticated;
grant insert (user_id, book_id, status), update (status) on public.reader_library to authenticated;

drop policy if exists reader_library_own on public.reader_library;
create policy reader_library_own on public.reader_library for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

notify pgrst, 'reload schema';
commit;
