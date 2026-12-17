create extension if not exists pgcrypto;

create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  author text not null,
  genre text not null check (genre in (
    'fantasia', 'romance', 'misterio', 'ciencia-ficcion', 'drama',
    'thriller', 'terror', 'juvenil', 'historica', 'no-ficcion'
  )),
  tone text not null default 'forest' check (tone in (
    'forest', 'coral', 'ink', 'violet', 'ocean', 'amber'
  )),
  sample_rating numeric(2,1) check (sample_rating is null or (sample_rating >= 0 and sample_rating <= 5)),
  featured boolean not null default false,
  cover_image text,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.books enable row level security;

create policy "books_public_read"
  on public.books
  for select
  using (true);
