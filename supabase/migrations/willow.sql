-- 折柳 • Run as the database owner. See docs/willow-supabase.md for setup.
begin;
create schema if not exists willow_private;
revoke all on schema willow_private from public, anon, authenticated;

create table if not exists willow_private.owners (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists willow_private.entries (
  id text primary key default gen_random_uuid()::text,
  details jsonb not null,  -- only explicitly accepted fields, no image bytes
  photo text,
  published boolean not null,
  created_at timestamptz not null default now()
);
create table if not exists willow_private.invites (
  digest bytea primary key,
  branch text not null,
  parent text,
  expires timestamptz not null default now() + interval '7 days'
);
create table if not exists willow_private.cooldowns (
  source bytea primary key,
  sent_at timestamptz not null default now()
);
alter table willow_private.owners enable row level security;
alter table willow_private.entries enable row level security;
alter table willow_private.invites enable row level security;
alter table willow_private.cooldowns enable row level security;
revoke all on all tables in schema willow_private from public, anon, authenticated;

create or replace function public.willow_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from willow_private.owners where user_id = auth.uid());
$$;

create or replace function willow_private.require_owner() returns void
language plpgsql set search_path = '' as $$
begin
  if not public.willow_owner() then
    raise insufficient_privilege using message = '此处仅限园主。';
  end if;
end;
$$;

-- Keep continuations on the same main branch. Static roots are maintained in Git.
create or replace function willow_private.check_branch(branch text, parent text) returns void
language plpgsql stable set search_path = '' as $$
begin
  if branch is null or branch not in ('故交','同行','远游','独坐','未寄') then
    raise exception '请选一枝。';
  end if;
  if parent is not null and parent !~ '^seed-[a-zA-Z0-9_-]{1,80}$' and not exists (
    select from willow_private.entries e where e.id = parent and e.published
      and e.details->>'kind' = 'note' and e.details->>'branch' = branch
      and e.details->>'parent' is null
  ) then
    raise exception '这枚笺还不能续写。';
  end if;
end;
$$;

create or replace function public.willow_invite(branch text, parent text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  secret text := replace(gen_random_uuid()::text, '-', '');
  deadline timestamptz;
begin
  perform willow_private.require_owner();
  perform willow_private.check_branch(branch, parent);
  delete from willow_private.invites i where i.expires <= now();
  insert into willow_private.invites (digest, branch, parent)
    values (sha256(convert_to(secret, 'UTF8')), branch, parent)
    returning expires into deadline;
  return jsonb_build_object('token', secret, 'expires', deadline);
end;
$$;

create or replace function public.willow_lookup(token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  invitation jsonb;
begin
  select jsonb_build_object('branch', i.branch, 'parent', i.parent, 'expires', i.expires)
    into invitation from willow_private.invites i
    where i.digest = sha256(convert_to(token, 'UTF8')) and i.expires > now();
  if not found then raise exception '这份邀请已失效或已使用。'; end if;
  return invitation;
end;
$$;

create or replace function public.willow_revoke(token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform willow_private.require_owner();
  delete from willow_private.invites i where i.digest = sha256(convert_to(token, 'UTF8'));
  return jsonb_build_object('revoked', found);
end;
$$;

-- Limit anonymous messages independently of invitations. Also cap the
-- moderation backlog even if forwarded headers are missing or inconsistent.
create or replace function willow_private.limit_flutter() returns void
language plpgsql set search_path = '' as $$
declare
  headers jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  client text := btrim(split_part(headers->>'x-forwarded-for', ',', 1));
begin
  delete from willow_private.cooldowns where sent_at <= now() - interval '1 minute';
  insert into willow_private.cooldowns(source)
    values (sha256(convert_to(coalesce(client, ''), 'UTF8'))) on conflict do nothing;
  if not found then raise exception '稍歇片刻，一分钟后再寄吧。'; end if;
  perform pg_advisory_xact_lock(hashtext('willow_private.limit_flutter'));
  if (select count(*) from willow_private.entries where not published and details->>'kind' = 'flutter') >= 100 then
    raise exception '待阅的飘笺已满，请过些时候再来。';
  end if;
end;
$$;

create or replace function public.willow_submit(entry jsonb, token text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Shanghai')::date;
  direct boolean := public.willow_owner() and token is null;
  invitation willow_private.invites%rowtype;
  kind text := entry->>'kind';
  branch text := entry->>'branch';
  parent text := nullif(entry->>'parent','');
  written text := entry->>'date';
  author text := nullif(btrim(entry->>'author'),'');
  title text := btrim(entry->>'title');
  body text := btrim(entry->>'body', E' \t\n\r');
  place text := nullif(btrim(entry->>'place'),'');
  github text := nullif(regexp_replace(btrim(entry->>'github'), '^@', ''),'');
  link text := nullif(entry->>'link','');
  station text := nullif(entry->>'map','');
  image text := nullif(entry->>'photo','');
  image_bytes bytea;
  hint text := btrim(entry->>'hint');
  unlock_on text := entry->>'unlockOn';
  accepted jsonb;
  new_id text;
begin
  if jsonb_typeof(entry) is distinct from 'object' or octet_length(entry::text) > 250000
     or exists (select from jsonb_each(entry) where jsonb_typeof(value) not in ('string','null')) then
    raise exception '笺的格式或大小不合适。';
  end if;
  if token is not null then
    -- A single DELETE wins even for concurrent submissions. Any validation
    -- error below rolls it back, so a typo never wastes a friend's invitation.
    delete from willow_private.invites i
      where i.digest = sha256(convert_to(token, 'UTF8')) and i.expires > now()
      returning i.* into invitation;
    if not found then raise exception '这份邀请已失效或已使用。'; end if;
    if kind is distinct from 'note' or branch is distinct from invitation.branch
       or parent is distinct from invitation.parent then
      raise exception '请在受邀的那一枝上落笔。';
    end if;
  elsif not direct and kind is distinct from 'flutter' then
    raise insufficient_privilege using message = '写实笺需要一份邀请。';
  end if;

  if body is null or body !~ '[^[:space:]]' or length(body) > 3000 or length(author) > 24 then
    raise exception '请写下正文（至多 3000 字），署名至多 24 字。';
  end if;
  if kind = 'flutter' then
    if length(body) > 140 or parent is not null or image is not null then
      raise exception '飘笺只收一两句话，至多 140 字。';
    end if;
    if not direct then perform willow_private.limit_flutter(); end if;
    accepted := jsonb_build_object('kind', kind, 'author', coalesce(author,'过客'),
      'body', body, 'date', today, 'title', '飘笺', 'branch', '未寄');
  else
    perform willow_private.check_branch(branch, parent);
    if kind is null or kind not in ('note','sealed') or author is null or author !~ '[^[:space:]]'
       or title is null or title !~ '[^[:space:]]' or length(title) > 60 or length(place) > 60
       or written is null or written !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception '请检查笺题、日期、地点与署名。';
    end if;
    if length(github) > 39 or github !~ '^[a-zA-Z0-9]+(-[a-zA-Z0-9]+)*$' then
      raise exception '请只填写 GitHub 用户名。';
    end if;
    if length(link) > 512 or link !~ '^/(blog|chores/(making|map))/'
       or length(station) > 512 or station !~ '^/chores/map/'
       or concat(link, station) ~ '[[:cntrl:][:space:]<>"\\]|/\.\.?(/|$)' then
      raise exception '请使用站内文章、造物录或足迹链接。';
    end if;
    if image is not null then
      if not starts_with(image, 'data:image/webp;base64,') then
        raise exception '插图须为 WebP 图片。';
      end if;
      image_bytes := decode(substr(image, 24), 'base64');
      if octet_length(image_bytes) not between 24 and 163840
         or substr(image_bytes, 1, 4) <> 'RIFF'::bytea
         or substr(image_bytes, 9, 7) <> 'WEBPVP8'::bytea
         or substr(image_bytes, 16, 1) not in (' '::bytea, 'L'::bytea, 'X'::bytea) then
        raise exception '插图须为 160 KiB 以内的 WebP 图片。';
      end if;
    end if;
    accepted := jsonb_strip_nulls(jsonb_build_object(
      'kind', kind, 'branch', branch, 'parent', parent, 'author', author,
      'date', written::date, 'title', title, 'body', body, 'place', place,
      'github', github, 'link', link, 'map', station,
      'photo', case when image is not null then 'stored' end));
    if kind = 'sealed' then
      if hint is null or hint !~ '[^[:space:]]' or length(hint) > 80 or unlock_on is null
         or unlock_on !~ '^\d{4}-\d{2}-\d{2}$' or unlock_on::date <= today then
        raise exception '请留下一句暗号（至多 80 字），解结日期须晚于今日。';
      end if;
      accepted := accepted || jsonb_build_object('hint', hint, 'sealedAt', now(), 'unlockOn', unlock_on::date);
    end if;
  end if;
  insert into willow_private.entries(details, photo, published)
    values (accepted, image, direct) returning id into new_id;
  return jsonb_build_object('id', new_id);
end;
$$;

create or replace function public.willow_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id) ||
    case when e.details->>'kind' = 'sealed' then
      jsonb_strip_nulls(jsonb_build_object('kind', 'sealed', 'date', e.details->>'date',
        'branch', e.details->>'branch', 'parent', e.details->>'parent', 'hint', e.details->>'hint',
        'sealedAt', e.details->>'sealedAt', 'unlockOn', e.details->>'unlockOn'))
    else e.details end order by e.created_at), '[]'::jsonb)
    from willow_private.entries e where e.published;
$$;

create or replace function public.willow_linked(path text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'title', e.details->>'title')
    order by e.created_at), '[]'::jsonb)
    from willow_private.entries e where e.published and e.details->>'kind' = 'note'
    and rtrim(split_part(path, '#', 1), '/') in (
      rtrim(split_part(e.details->>'link', '#', 1), '/'),
      rtrim(split_part(e.details->>'map', '#', 1), '/'));
$$;

create or replace function public.willow_photo(id text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(e.photo) from willow_private.entries e where e.id = $1
    and e.details->>'kind' = 'note' and (e.published or public.willow_owner());
$$;

create or replace function public.willow_queue() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform willow_private.require_owner();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', e.id) || e.details
    order by e.created_at), '[]'::jsonb) from willow_private.entries e where not e.published);
end;
$$;

create or replace function public.willow_review(id text, approve boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform willow_private.require_owner();
  if approve is null then raise exception '请选择通过或退回。'; end if;
  if approve then
    update willow_private.entries e set published = true where e.id = $1 and not e.published;
  else
    delete from willow_private.entries e where e.id = $1 and not e.published;
  end if;
  if not found then raise exception '这枚笺已不在待阅中。'; end if;
  return jsonb_build_object('id', id);
end;
$$;

create or replace function public.willow_unlock(id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform willow_private.require_owner();
  update willow_private.entries e
    set details = e.details || jsonb_build_object('kind', 'note', 'openedAt', now())
    where e.id = $1 and e.published and e.details->>'kind' = 'sealed'
      and (e.details->>'unlockOn')::date <= (now() at time zone 'Asia/Shanghai')::date;
  if not found then raise exception '尚未到解结之日，或此笺已解。'; end if;
  return jsonb_build_object('id', id);
end;
$$;

-- Supabase projects can also grant EXECUTE directly through default privileges.
revoke all on all functions in schema willow_private from public, anon, authenticated;
revoke all on function public.willow_owner(), public.willow_list(), public.willow_linked(text),
  public.willow_photo(text), public.willow_lookup(text), public.willow_submit(jsonb,text),
  public.willow_invite(text,text), public.willow_queue(), public.willow_review(text,boolean),
  public.willow_unlock(text), public.willow_revoke(text) from public, anon, authenticated;
grant execute on function public.willow_owner(), public.willow_list(), public.willow_linked(text),
  public.willow_photo(text), public.willow_lookup(text), public.willow_submit(jsonb,text)
  to anon, authenticated;
grant execute on function public.willow_invite(text,text), public.willow_queue(),
  public.willow_review(text,boolean), public.willow_unlock(text), public.willow_revoke(text)
  to authenticated;
notify pgrst, 'reload schema';
commit;
