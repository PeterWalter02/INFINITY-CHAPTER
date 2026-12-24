-- Run as database owner after migrating. Fixture accounts and posts are rolled back.
begin;

insert into auth.users(id) values ('a0000000-0000-4000-8000-000000000041'),
  ('a0000000-0000-4000-8000-000000000042'), ('a0000000-0000-4000-8000-000000000043');
insert into private.catalog_editors(user_id) values ('a0000000-0000-4000-8000-000000000043');
insert into public.profiles(user_id, username) values ('a0000000-0000-4000-8000-000000000041', 'LectorPrueba');

set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000041';

do $$
declare thread uuid;
begin
  thread := public.forum_create_thread('Lectura de prueba', 'Este es un mensaje de prueba.', 'lecturas', true);
  perform set_config('forum_test.thread', thread::text, true);
  assert exists (select id from public.forum_threads where id = thread and author_name = 'LectorPrueba' and spoiler);
  for i in 1..2 loop
    perform public.forum_create_thread(format('Conversación de prueba %s', i), 'Otro mensaje de prueba.', 'general', false);
  end loop;
  begin
    perform public.forum_create_thread('Demasiadas conversaciones', 'Este intento supera el límite.', 'lecturas', false);
    raise exception 'Expected rate limit';
  exception when raise_exception then
    if sqlerrm <> 'forum_rate_limited' then raise; end if;
  end;
  begin
    update public.forum_threads set hidden = true where id = thread;
    raise exception 'Reader changed a moderation field';
  exception when insufficient_privilege then null;
  end;
  begin
    perform author_id from public.forum_threads where id = thread;
    raise exception 'Reader accessed author UUID';
  exception when insufficient_privilege then null;
  end;
end $$;

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000042';
do $$
declare
  thread uuid := current_setting('forum_test.thread')::uuid;
  reply uuid;
begin
  reply := public.forum_reply(thread, 'La primera respuesta.', false);
  perform set_config('forum_test.reply', reply::text, true);
  perform public.forum_report(thread, reply, 'spam');
  perform public.forum_report(thread, null, 'spoiler');
  begin
    perform public.forum_report(thread, null, 'otro');
    raise exception 'Expected duplicate report error';
  exception when raise_exception then
    if sqlerrm <> 'forum_duplicate_report' then raise; end if;
  end;
  begin
    perform public.forum_report_queue('open', 0);
    raise exception 'Reader accessed report queue';
  exception when insufficient_privilege then null;
  end;
end $$;

set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000043';
do $$
declare
  thread uuid := current_setting('forum_test.thread')::uuid;
  reply uuid := current_setting('forum_test.reply')::uuid;
  reply_report uuid;
  thread_report uuid;
begin
  select id into strict reply_report from public.forum_report_queue('open', 0) where reply_id = reply;
  select id into strict thread_report from public.forum_report_queue('open', 0) where thread_id = thread and reply_id is null;
  perform public.forum_review_report(reply_report, 'hide');
  assert not exists (select id from public.forum_replies where id = reply);
  perform public.forum_review_report(reply_report, 'restore');
  assert exists (select id from public.forum_replies where id = reply);
  perform public.forum_set_locked(thread, true);
  begin
    perform public.forum_reply(thread, 'Respuesta al hilo cerrado.', false);
    raise exception 'Expected closed thread error';
  exception when raise_exception then
    if sqlerrm <> 'forum_thread_closed' then raise; end if;
  end;
  perform public.forum_set_locked(thread, false);
  perform public.forum_review_report(thread_report, 'hide');
  perform set_config('forum_test.thread_report', thread_report::text, true);
end $$;

set local role anon;
reset request.jwt.claim.sub;
do $$
declare thread uuid := current_setting('forum_test.thread')::uuid;
begin
  assert not exists (select id from public.forum_threads where id = thread);
  assert not exists (select id from public.forum_replies where thread_id = thread);
  begin
    perform public.forum_reply(thread, 'Anónimo sin permiso.', false);
    raise exception 'Anonymous reader could write';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.forum_report_queue('open', 0);
    raise exception 'Anonymous reader could see reports';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000043';
select public.forum_review_report(current_setting('forum_test.thread_report')::uuid, 'restore');
set local role anon;
reset request.jwt.claim.sub;
do $$
begin
  assert exists (select id from public.forum_threads where id = current_setting('forum_test.thread')::uuid);
  assert exists (select id from public.forum_replies where id = current_setting('forum_test.reply')::uuid);
end $$;

rollback;
