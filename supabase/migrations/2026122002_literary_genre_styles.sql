begin;

-- Extend the palettes already installed in Supabase without dropping accepted legacy values.
do $$
declare
  palette constant text[] := array['terracotta', 'heather', 'petrol', 'carmine', 'denim', 'periwinkle', 'vellum'];
  rule record;
  existing_check text;
begin
  for rule in
    select * from (values
      ('public.genres'::regclass, 'genres_icon_check', 'icon', array['compass', 'poetico', 'community', 'masks', 'bookmark', 'columns', 'brain']),
      ('public.genres'::regclass, 'genres_tone_check', 'tone', palette),
      ('public.genres'::regclass, 'genres_default_cover_tone_check', 'default_cover_tone', palette),
      ('public.books'::regclass, 'books_tone_check', 'tone', palette)
    ) as rules(target_table, constraint_name, column_name, added_values)
  loop
    select pg_get_expr(conbin, conrelid) into strict existing_check
    from pg_constraint
    where conrelid = rule.target_table and conname = rule.constraint_name and contype = 'c';

    execute format('alter table %s drop constraint %I', rule.target_table, rule.constraint_name);
    execute format('alter table %s add constraint %I check ((%s) or %I = any (%L::text[]))',
      rule.target_table, rule.constraint_name, existing_check, rule.column_name, rule.added_values);
  end loop;
end $$;

-- These are the catalog IDs already in use, including "k" (Narrativa).
with styles(id, name, icon, tone) as (values
  ('aventuras', 'Aventuras', 'compass', 'terracotta'),
  ('poesia', 'Poesía', 'poetico', 'heather'),
  ('social', 'Literatura social', 'community', 'petrol'),
  ('teatro', 'Teatro', 'masks', 'carmine'),
  ('k', 'Narrativa', 'bookmark', 'denim'),
  ('psicologica', 'Narrativa psicológica', 'brain', 'periwinkle'),
  ('clasicos', 'Clásicos', 'columns', 'vellum')
), saved_styles as (
  insert into public.genres (id, name, icon, tone, default_cover_tone)
  select id, name, icon, tone, tone from styles
  on conflict (id) do update set
    icon = excluded.icon, tone = excluded.tone, default_cover_tone = excluded.default_cover_tone
  returning id, default_cover_tone
)
update public.books as book set tone = style.default_cover_tone
from saved_styles as style
where book.genre = style.id and book.tone is distinct from style.default_cover_tone;

commit;
