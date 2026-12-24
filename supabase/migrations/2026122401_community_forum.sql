begin;

create table public.forum_threads (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users(id) on delete set null,
  author_name text not null,
  title text not null check (char_length(btrim(title)) between 5 and 120),
  body text not null check (char_length(btrim(body)) between 10 and 4000),
  category text not null check (category in ('lecturas', 'recomendaciones', 'general')),
  spoiler boolean not null default false,
  locked boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.forum_replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.forum_threads(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  author_name text not null,
  body text not null check (char_length(btrim(body)) between 2 and 2000),
  spoiler boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  unique (thread_id, id)
);

create table public.forum_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users(id) on delete set null,
  thread_id uuid not null references public.forum_threads(id) on delete cascade,
  reply_id uuid,
  reason text not null check (reason in ('spam', 'conducta', 'spoiler', 'otro')),
  status text not null default 'open' check (status in ('open', 'dismissed', 'hidden')),
  created_at timestamptz not null default now(),
  foreign key (thread_id, reply_id) references public.forum_replies(thread_id, id) on delete cascade
);

create unique index forum_report_once on public.forum_reports (reporter_id, thread_id, reply_id) nulls not distinct
  where reporter_id is not null;
create index forum_threads_recent on public.forum_threads (created_at desc, id) where not hidden;
create index forum_replies_recent on public.forum_replies (thread_id, created_at desc, id) where not hidden;
create index forum_thread_rate on public.forum_threads (author_id, created_at desc);
create index forum_reply_rate on public.forum_replies (author_id, created_at desc);
create index forum_report_rate on public.forum_reports (reporter_id, created_at desc);
create index forum_report_queue_idx on public.forum_reports (status, created_at desc, id);
create index forum_report_target on public.forum_reports (thread_id, reply_id);

alter table public.forum_threads enable row level security;
alter table public.forum_replies enable row level security;
alter table public.forum_reports enable row level security;

revoke all on public.forum_threads, public.forum_replies, public.forum_reports from public, anon, authenticated;
grant select (id, author_name, title, body, category, spoiler, locked, created_at) on public.forum_threads to anon, authenticated;
grant select (id, thread_id, author_name, body, spoiler, created_at) on public.forum_replies to anon, authenticated;
create policy forum_threads_visible on public.forum_threads for select to anon, authenticated using (not hidden);
create policy forum_replies_visible on public.forum_replies for select to anon, authenticated using (
  not hidden and exists (select 1 from public.forum_threads t where t.id = thread_id)
);

-- Serialize writes by the current account so concurrent submissions cannot bypass the limits.
create function private.forum_actor() returns uuid language plpgsql security invoker set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'forum_auth_required' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 255));
  return actor;
end;
$$;
revoke all on function private.forum_actor() from public, anon, authenticated;

create function private.forum_author_name(p_actor uuid) returns text language sql stable set search_path = '' as $$
  select coalesce((select nullif(btrim(username), '') from public.profiles where user_id = p_actor), 'Lector/a');
$$;
revoke all on function private.forum_author_name(uuid) from public, anon, authenticated;

create function public.forum_create_thread(p_title text, p_body text, p_category text, p_spoiler boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.forum_actor();
  result uuid;
begin
  if (select count(*) from public.forum_threads where author_id = actor and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'forum_rate_limited';
  end if;
  insert into public.forum_threads(author_id, author_name, title, body, category, spoiler)
    values (actor, private.forum_author_name(actor), btrim(p_title), btrim(p_body), p_category, p_spoiler)
    returning id into result;
  return result;
end;
$$;

create function public.forum_reply(p_thread uuid, p_body text, p_spoiler boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.forum_actor();
  result uuid;
begin
  perform 1 from public.forum_threads where id = p_thread and not hidden and not locked for share;
  if not found then raise exception 'forum_thread_closed'; end if;
  if (select count(*) from public.forum_replies where author_id = actor and created_at > now() - interval '1 minute') >= 5 then
    raise exception 'forum_rate_limited';
  end if;
  insert into public.forum_replies(thread_id, author_id, author_name, body, spoiler)
    values (p_thread, actor, private.forum_author_name(actor), btrim(p_body), p_spoiler)
    returning id into result;
  return result;
end;
$$;

create function public.forum_report(p_thread uuid, p_reply uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := private.forum_actor();
begin
  perform 1 from public.forum_threads where id = p_thread and not hidden for share;
  if not found then raise exception 'forum_unavailable_post'; end if;
  if p_reply is not null then
    perform 1 from public.forum_replies where id = p_reply and thread_id = p_thread and not hidden for share;
    if not found then raise exception 'forum_unavailable_post'; end if;
  end if;
  if (select count(*) from public.forum_reports where reporter_id = actor and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'forum_rate_limited';
  end if;
  insert into public.forum_reports(reporter_id, thread_id, reply_id, reason) values (actor, p_thread, p_reply, p_reason);
exception when unique_violation then raise exception 'forum_duplicate_report';
end;
$$;

create function public.forum_report_queue(p_status text, p_offset integer)
returns table (id uuid, thread_id uuid, reply_id uuid, title text, body text, author_name text, reason text, status text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.can_edit_catalog() then raise exception 'forum_moderator_required' using errcode = '42501'; end if;
  return query
    select p.id, p.thread_id, p.reply_id, t.title, coalesce(r.body, t.body), coalesce(r.author_name, t.author_name), p.reason, p.status, p.created_at
    from public.forum_reports p join public.forum_threads t on t.id = p.thread_id
    left join public.forum_replies r on r.id = p.reply_id
    where p.status = p_status order by p.created_at desc, p.id limit 21 offset greatest(p_offset, 0);
end;
$$;

create function public.forum_review_report(p_report uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare report public.forum_reports;
begin
  if auth.uid() is null or not public.can_edit_catalog() then raise exception 'forum_moderator_required' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(118, 241);
  select * into report from public.forum_reports where id = p_report for update;
  if not found then raise exception 'forum_unavailable_post'; end if;
  if p_action = 'dismiss' and report.status = 'open' then
    update public.forum_reports set status = 'dismissed' where id = p_report;
  elsif (p_action = 'hide' and report.status = 'open') or (p_action = 'restore' and report.status = 'hidden') then
    if report.reply_id is null then
      update public.forum_threads set hidden = (p_action = 'hide') where id = report.thread_id;
    else
      update public.forum_replies set hidden = (p_action = 'hide') where id = report.reply_id;
    end if;
    update public.forum_reports set status = case when p_action = 'hide' then 'hidden' else 'dismissed' end
    where thread_id = report.thread_id and reply_id is not distinct from report.reply_id
      and status in ('open', 'hidden');
  else
    raise exception 'forum_report_changed';
  end if;
end;
$$;

create function public.forum_set_locked(p_thread uuid, p_locked boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.can_edit_catalog() then raise exception 'forum_moderator_required' using errcode = '42501'; end if;
  update public.forum_threads set locked = p_locked where id = p_thread and not hidden;
  if not found then raise exception 'forum_unavailable_post'; end if;
end;
$$;

revoke all on function public.forum_create_thread(text,text,text,boolean), public.forum_reply(uuid,text,boolean),
  public.forum_report(uuid,uuid,text), public.forum_report_queue(text,integer),
  public.forum_review_report(uuid,text), public.forum_set_locked(uuid,boolean) from public, anon, authenticated;
grant execute on function public.forum_create_thread(text,text,text,boolean), public.forum_reply(uuid,text,boolean),
  public.forum_report(uuid,uuid,text), public.forum_report_queue(text,integer),
  public.forum_review_report(uuid,text), public.forum_set_locked(uuid,boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
