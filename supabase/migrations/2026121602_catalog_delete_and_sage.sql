grant delete on public.books to authenticated;

create policy books_editor_delete on public.books
  for delete to authenticated using ((select public.can_edit_catalog()));

alter table public.books drop constraint books_tone_check;
alter table public.books add constraint books_tone_check check (
  tone in (
    'forest', 'coral', 'ink', 'violet', 'ocean', 'amber',
    'burgundy', 'gold', 'sepia', 'teal', 'sage'
  )
);

-- Switch the previous default for Fantasy, preserving other color selections.
update public.books set tone = 'sage' where genre = 'fantasia' and tone = 'forest';
