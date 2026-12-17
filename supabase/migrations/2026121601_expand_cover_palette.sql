alter table public.books
  drop constraint books_tone_check,
  add constraint books_tone_check check (tone in (
    'forest', 'coral', 'ink', 'violet', 'ocean', 'amber',
    'burgundy', 'gold', 'sepia', 'teal'
  ));
