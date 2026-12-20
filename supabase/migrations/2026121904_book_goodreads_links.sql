-- Goodreads links and rating sources are independent. Keep the existing JSONB
-- column, HTTPS checks and editor-only write policies.
create or replace function private.valid_book_reading_links(links jsonb)
returns boolean language sql immutable strict set search_path = ''
return case when jsonb_typeof(links) <> 'object' then false else not exists (
  select 1
  from jsonb_each(links) as link
  left join (values ('fnac', 'fnac[.]es'), ('casa_del_libro', 'casadellibro[.]com'),
    ('amazon', 'amazon[.]es'), ('kindle', 'amazon[.]es'), ('goodreads', 'goodreads[.]com')) as store(key, domain_pattern)
    on store.key = link.key
  where store.key is null or jsonb_typeof(link.value) <> 'string'
    or not private.is_book_https_url(link.value #>> '{}')
    or (link.value #>> '{}') !~* ('^https://(www[.])?' || store.domain_pattern || '([/?#]|$)')
) end;
