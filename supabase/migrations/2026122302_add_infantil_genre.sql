begin;

do $$
declare
  palette constant text[] := array['lime'];
  rule record;
  existing_check text;
begin
  for rule in
    select * from (values
      ('public.genres'::regclass, 'genres_icon_check', 'icon', array['rocket']),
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

insert into public.genres (id, name, icon, tone, default_cover_tone)
values ('infantil', 'Infantil', 'rocket', 'lime', 'lime')
on conflict (id) do update set
  name = excluded.name,
  icon = excluded.icon,
  tone = excluded.tone,
  default_cover_tone = excluded.default_cover_tone;

commit;
