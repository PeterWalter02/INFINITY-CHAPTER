begin;

create or replace function public.admin_grant_role(target_user_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  confirmed_at timestamptz;
begin
  if auth.uid() is null or not public.can_edit_catalog() then
    raise insufficient_privilege using message = 'Administrator access required';
  end if;

  select u.email_confirmed_at into confirmed_at
  from auth.users as u
  where u.id = target_user_id and not u.is_anonymous and u.deleted_at is null
  for update;

  if not found then return 'not_found'; end if;
  if confirmed_at is null then return 'unconfirmed'; end if;

  insert into private.catalog_editors (user_id) values (target_user_id)
  on conflict (user_id) do nothing;
  return 'granted';
end;
$$;

revoke all on function public.admin_grant_role(uuid) from public, anon, authenticated;
grant execute on function public.admin_grant_role(uuid) to authenticated;

commit;
