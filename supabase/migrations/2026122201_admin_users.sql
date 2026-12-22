begin;

create function public.admin_list_users(page_number integer default 1)
returns table (
  id uuid, email text, username text, created_at timestamptz, last_sign_in_at timestamptz,
  email_confirmed_at timestamptz, is_admin boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.can_edit_catalog() then
    raise insufficient_privilege using message = 'Administrator access required';
  end if;
  if page_number is null or page_number not between 1 and 10000 then
    raise invalid_parameter_value using message = 'Invalid page number';
  end if;

  return query
    select u.id, u.email::text, p.username, u.created_at, u.last_sign_in_at, u.email_confirmed_at, e.user_id is not null
    from auth.users as u
    left join public.profiles as p on p.user_id = u.id
    left join private.catalog_editors as e on e.user_id = u.id
    where not u.is_anonymous and u.deleted_at is null
    order by u.created_at desc nulls last, u.id desc
    limit 26 offset ((page_number - 1) * 25);
end;
$$;

create function public.admin_user_deletion_status(target_user_id uuid)
returns text
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.can_edit_catalog() then
    raise insufficient_privilege using message = 'Administrator access required';
  end if;
  if target_user_id = auth.uid() or exists (
    select 1 from private.catalog_editors where user_id = target_user_id
  ) then
    return 'protected';
  end if;
  if exists (
    select 1 from auth.users where id = target_user_id and not is_anonymous and deleted_at is null
  ) then
    return 'allowed';
  end if;
  return 'not_found';
end;
$$;

revoke all on function public.admin_list_users(integer), public.admin_user_deletion_status(uuid) from public, anon, authenticated;
grant execute on function public.admin_list_users(integer), public.admin_user_deletion_status(uuid) to authenticated;

commit;
