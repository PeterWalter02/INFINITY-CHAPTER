begin;

alter table public.reader_library
  add column if not exists rating integer,
  add column if not exists review text,
  add column if not exists reviewed_at timestamptz;

alter table public.reader_library
  drop constraint if exists reader_library_rating_check;
alter table public.reader_library
  add constraint reader_library_rating_check check (rating between 1 and 5);

alter table public.reader_library
  drop constraint if exists reader_library_review_check;
alter table public.reader_library
  add constraint reader_library_review_check check (
    review is null or char_length(btrim(review)) between 1 and 2000
  );

create or replace function private.reader_library_review_sync()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status <> 'read' then
    new.rating := null;
    new.review := null;
    new.reviewed_at := null;
    return new;
  end if;
  if tg_op = 'UPDATE' and (new.rating is distinct from old.rating or new.review is distinct from old.review) then
    new.reviewed_at := timezone('utc', now());
  elsif new.rating is not null or new.review is not null then
    new.reviewed_at := coalesce(new.reviewed_at, timezone('utc', now()));
  else
    new.reviewed_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists reader_library_review_sync on public.reader_library;
create trigger reader_library_review_sync
  before insert or update on public.reader_library
  for each row execute function private.reader_library_review_sync();

revoke insert (user_id, book_id, status, rating, review), update (status, rating, review) on public.reader_library from authenticated;
grant insert (user_id, book_id, status, rating, review) on public.reader_library to authenticated;
grant update (status, rating, review) on public.reader_library to authenticated;

notify pgrst, 'reload schema';
commit;
