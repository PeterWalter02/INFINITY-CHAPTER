begin;

alter table public.books enable row level security;
grant delete on public.books to authenticated;

drop policy if exists books_editor_delete on public.books;
create policy books_editor_delete on public.books
  for delete to authenticated using ((select public.can_edit_catalog()));

commit;
