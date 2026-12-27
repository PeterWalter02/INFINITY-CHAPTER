begin;

-- `book_id`, `score`, `reason` and `reason_book_id` are also RETURNS TABLE
-- output variables. Resolve unqualified names in CTEs as columns to avoid
-- runtime "column reference is ambiguous" errors in PL/pgSQL.
create or replace function public.recommend_books_for_reader(p_limit integer default 8)
returns table (
  book_id uuid,
  score double precision,
  reason text,
  reason_book_id uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  reader_id constant uuid := auth.uid();
  max_items constant integer := least(greatest(coalesce(p_limit, 8), 1), 20);
begin
  if reader_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  return query
    with my_ratings as (
      select l.book_id, l.rating
      from public.reader_library as l
      join public.books as b on b.id = l.book_id
      where l.user_id = reader_id and l.status = 'read' and l.rating is not null
    ),
    my_library as (
      select l.book_id from public.reader_library as l where l.user_id = reader_id
    ),
    my_liked as (
      select r.book_id, r.rating, b.genre, lower(btrim(b.author)) as author_key
      from my_ratings as r
      join public.books as b on b.id = r.book_id
      where r.rating >= 4
    ),
    book_genres_all as (
      select bg.book_id, bg.genre_id from public.book_genres as bg
      union
      select b.id, b.genre from public.books as b
    ),
    book_avg as (
      select l.book_id, avg(l.rating)::double precision as avg_rating
      from public.reader_library as l
      where l.status = 'read' and l.rating is not null
      group by l.book_id
    ),
    book_rating as (
      select b.id as book_id,
        coalesce(a.avg_rating, b.rating::double precision, 0.0::double precision) as rating
      from public.books as b
      left join book_avg as a on a.book_id = b.id
    ),
    similarity as (
      select o.user_id,
        count(*)::double precision as overlap,
        sum(case
          when (m.rating >= 4 and o.rating >= 4) or (m.rating <= 2 and o.rating <= 2) then 1.0::double precision
          else greatest(0.0::double precision, 1.0 - abs(m.rating - o.rating)::double precision / 4.0)
        end) / count(*) as similarity
      from my_ratings as m
      join public.reader_library as o
        on o.book_id = m.book_id and o.status = 'read' and o.rating is not null
        and o.user_id <> reader_id
      group by o.user_id
      having count(*) >= 2
    ),
    similar_readers as (
      select user_id, similarity from similarity where similarity >= 0.6
    ),
    collaborative as (
      select o.book_id,
        round((((sum(s.similarity * o.rating::double precision) / sum(s.similarity))
          * (1.0 + least(sum(s.similarity), 10.0::double precision) / 5.0))::numeric), 4)::double precision as score
      from public.reader_library as o
      join similar_readers as s on s.user_id = o.user_id
      join public.books as b on b.id = o.book_id
      where o.status = 'read' and o.rating >= 4
        and o.book_id not in (select book_id from my_library)
        and o.book_id not in (select book_id from my_ratings where rating <= 2)
        and (select count(*) from my_ratings) >= 5
      group by o.book_id
    ),
    affinity_matches as (
      select b.id as book_id, l.book_id as liked_book_id,
        (l.rating::double precision + case when lower(btrim(b.author)) = l.author_key then 2.0 else 0.0 end) as strength
      from public.books as b
      join my_liked as l
        on lower(btrim(b.author)) = l.author_key
        or exists (
          select 1 from book_genres_all as g
          where g.book_id = b.id and g.genre_id = l.genre
        )
      where b.id not in (select book_id from my_library)
    ),
    affinity as (
      select m.book_id,
        round(((max(m.strength) + coalesce(max(c.rating), 0.0::double precision) / 2.0)::numeric), 4)::double precision as score,
        (array_agg(m.liked_book_id order by m.strength desc, m.liked_book_id))[1] as reason_book_id
      from affinity_matches as m
      join book_rating as c on c.book_id = m.book_id
      group by m.book_id
    ),
    popular as (
      select c.book_id, round(c.rating::numeric, 4)::double precision as score
      from book_rating as c
      where c.book_id not in (select book_id from my_library)
    ),
    ranked as (
      select 1 as tier, row_number() over (order by score desc, book_id) as pos,
        book_id, score, 'similar'::text as reason, null::uuid as reason_book_id
      from collaborative
      union all
      select 2, row_number() over (order by score desc, book_id),
        book_id, score, 'affinity'::text, reason_book_id
      from affinity
      union all
      select 3, row_number() over (order by score desc, book_id),
        book_id, score, 'popular'::text, null::uuid
      from popular
    ),
    dedup as (
      select distinct on (book_id) book_id, score, reason, reason_book_id, tier, pos
      from ranked
      order by book_id, tier, pos
    )
    select book_id, score, reason, reason_book_id
    from dedup
    order by tier, pos
    limit max_items;
end;
$$;

revoke all on function public.recommend_books_for_reader(integer) from public, anon, authenticated;
grant execute on function public.recommend_books_for_reader(integer) to authenticated;

notify pgrst, 'reload schema';
commit;
