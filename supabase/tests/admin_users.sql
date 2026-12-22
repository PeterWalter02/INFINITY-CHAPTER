-- Run against a development database as the database owner. All fixtures are rolled back.
begin;

insert into auth.users (id, email, created_at, last_sign_in_at, is_anonymous, deleted_at, email_confirmed_at) values
  ('a0000000-0000-4000-8000-000000000001', 'editor@example.test', '2099-01-01', '2099-01-01', false, null, '2099-01-01'),
  ('a0000000-0000-4000-8000-000000000002', 'lector@example.test', '2099-01-02', null, false, null, '2099-01-02'),
  ('a0000000-0000-4000-8000-000000000003', 'editor2@example.test', '2099-01-03', null, false, null, null),
  ('a0000000-0000-4000-8000-000000000004', null, '2099-01-04', null, true, null, null),
  ('a0000000-0000-4000-8000-000000000005', 'anterior@example.test', '2099-01-05', null, false, '2099-01-06', '2099-01-05'),
  ('a0000000-0000-4000-8000-000000000006', 'pendiente@example.test', '2099-01-06', null, false, null, null);

insert into private.catalog_editors (user_id) values
  ('a0000000-0000-4000-8000-000000000001'), ('a0000000-0000-4000-8000-000000000003');
insert into public.profiles (user_id, username) values ('a0000000-0000-4000-8000-000000000002', 'lector_prueba');

set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000001';

do $$
begin
  if not exists (select from public.admin_list_users() where email = 'lector@example.test' and username = 'lector_prueba'
    and not is_admin and last_sign_in_at is null) then raise exception 'Missing reader'; end if;
  if not exists (select from public.admin_list_users() where email = 'editor@example.test' and is_admin
    and last_sign_in_at is not null) then raise exception 'Missing administrator'; end if;
  if exists (select from public.admin_list_users() where id in ('a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000005'))
    then raise exception 'Excluded identities were listed'; end if;
  if public.admin_user_deletion_status('a0000000-0000-4000-8000-000000000001') <> 'protected' or
    public.admin_user_deletion_status('a0000000-0000-4000-8000-000000000003') <> 'protected' or
    public.admin_user_deletion_status('a0000000-0000-4000-8000-000000000002') <> 'allowed' or
    public.admin_user_deletion_status('a0000000-0000-4000-8000-000000000005') <> 'not_found'
    then raise exception 'Invalid deletion permission'; end if;
end;
$$;

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000002';

do $$
begin
  begin
    perform public.admin_list_users();
    raise exception 'A reader could list accounts';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_user_deletion_status('a0000000-0000-4000-8000-000000000002');
    raise exception 'A reader could request deletion status';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_grant_role('a0000000-0000-4000-8000-000000000002');
    raise exception 'A reader could grant their own role';
  exception when insufficient_privilege then null;
  end;
  if has_function_privilege('anon', 'public.admin_list_users(integer)', 'execute') or
    has_function_privilege('anon', 'public.admin_user_deletion_status(uuid)', 'execute') or
    has_function_privilege('anon', 'public.admin_grant_role(uuid)', 'execute')
    then raise exception 'An anonymous user had administrative privileges'; end if;
end;
$$;

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000001';

do $$
declare
  reader constant uuid := 'a0000000-0000-4000-8000-000000000002';
  pending constant uuid := 'a0000000-0000-4000-8000-000000000006';
begin
  if public.admin_grant_role(pending) <> 'unconfirmed' then raise exception 'An unverified account could be promoted'; end if;
  if public.admin_grant_role('a0000000-0000-4000-8000-000000000004') <> 'not_found' or
    public.admin_grant_role('a0000000-0000-4000-8000-000000000005') <> 'not_found'
    then raise exception 'An ineligible account could be promoted'; end if;
  if public.admin_grant_role(reader) <> 'granted' then raise exception 'An editor could not grant the role'; end if;
  if public.admin_grant_role(reader) <> 'granted' then raise exception 'Repeating a grant failed'; end if;
  if public.admin_user_deletion_status(reader) <> 'protected' then raise exception 'A promoted account is not protected'; end if;
  if not exists (select from public.admin_list_users() where id = reader and is_admin)
    then raise exception 'A promoted account still appears as a reader'; end if;
end;
$$;

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000002';

do $$
begin
  if not public.can_edit_catalog() then raise exception 'The new administrator lacks catalogue access'; end if;
end;
$$;

rollback;
