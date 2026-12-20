-- Resolve the private helper when defining the function, not in the editor's
-- session. Keep the validation under the caller's role without granting access to private.
create or replace function private.valid_book_reading_links(links jsonb)
returns boolean language sql immutable strict set search_path = ''
return case when jsonb_typeof(links) <> 'object' then false else not exists (
  select 1
  from jsonb_each(links) as link
  left join (values ('fnac', 'fnac[.]es'), ('casa_del_libro', 'casadellibro[.]com'),
    ('amazon', 'amazon[.]es'), ('kindle', 'amazon[.]es')) as store(key, domain_pattern)
    on store.key = link.key
  where store.key is null or jsonb_typeof(link.value) <> 'string'
    or not private.is_book_https_url(link.value #>> '{}')
    or (link.value #>> '{}') !~* ('^https://(www[.])?' || store.domain_pattern || '([/?#]|$)')
) end;

alter table public.books
  drop constraint books_check,
  add constraint books_rating_source_url_check check (rating_source_url is null or private.is_book_https_url(rating_source_url));
