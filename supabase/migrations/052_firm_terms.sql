-- 054_firm_terms.sql
-- Firm terms are versioned and managed by super admins. One version is published at a time.

create table if not exists public.firm_terms (
  id           uuid primary key default gen_random_uuid(),
  version      text not null unique check (char_length(btrim(version)) between 1 and 40),
  body         text[] not null check (cardinality(body) > 0),
  status       text not null default 'draft' check (status in ('draft', 'published', 'retired')),
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  published_by uuid references auth.users(id) on delete set null,
  published_at timestamptz
);

-- Only one published version can exist at any time.
create unique index if not exists firm_terms_one_published
  on public.firm_terms (status) where status = 'published';

alter table public.firm_terms enable row level security;
revoke all on public.firm_terms from anon, authenticated;

-- 1. Firm staff read the published version. Nobody else can read drafts through the API.
create or replace function public.get_published_firm_terms()
returns table (version text, body text[], published_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.marketing_access ma
    where ma.user_id = auth.uid()
      and ma.role = 'firm'
      and ma.revoked_at is null
      and not public.is_suspended(auth.uid())
  ) then
    raise exception 'Firm staff only' using errcode = '42501';
  end if;

  return query
  select t.version, t.body, t.published_at
  from public.firm_terms t
  where t.status = 'published';
end;
$$;

-- 2. Super admin list: every version, with its status.
create or replace function public.super_admin_list_firm_terms()
returns table (
  id           uuid,
  version      text,
  status       text,
  body         text[],
  created_at   timestamptz,
  published_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (public.has_role(auth.uid(), 'super_admin') and public.is_active_platform_admin(auth.uid())) then
    raise exception 'Super admins only' using errcode = '42501';
  end if;

  return query
  select t.id, t.version, t.status, t.body, t.created_at, t.published_at
  from public.firm_terms t
  order by t.created_at desc;
end;
$$;

-- 3. Create a draft. Drafts are never shown to firms.
create or replace function public.super_admin_create_firm_terms(
  _version text,
  _body    text[],
  _reason  text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  _id uuid;
begin
  if not (public.has_role(auth.uid(), 'super_admin') and public.is_active_platform_admin(auth.uid())) then
    raise exception 'Super admins only' using errcode = '42501';
  end if;
  if coalesce(btrim(_reason), '') = '' then
    raise exception 'A reason is required';
  end if;

  insert into public.firm_terms (version, body, status, created_by)
  values (btrim(_version), _body, 'draft', auth.uid())
  returning id into _id;

  perform public.log_admin_action(
    'firm_terms.draft_created', 'firm_terms', _id, _reason,
    jsonb_build_object('version', btrim(_version))
  );
  return _id;
exception
  when unique_violation then
    raise exception 'A version with that label already exists';
end;
$$;

-- 4. Publish a draft. The current published version is retired in the same step.
create or replace function public.super_admin_publish_firm_terms(
  _id     uuid,
  _reason text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _t public.firm_terms;
begin
  if not (public.has_role(auth.uid(), 'super_admin') and public.is_active_platform_admin(auth.uid())) then
    raise exception 'Super admins only' using errcode = '42501';
  end if;
  if coalesce(btrim(_reason), '') = '' then
    raise exception 'A reason is required';
  end if;

  select * into _t from public.firm_terms where id = _id;
  if _t.id is null then
    raise exception 'Not found';
  end if;
  if _t.status <> 'draft' then
    raise exception 'Only a draft can be published';
  end if;

  update public.firm_terms
  set status = 'retired'
  where status = 'published';

  update public.firm_terms
  set status = 'published', published_by = auth.uid(), published_at = now()
  where id = _id;

  perform public.log_admin_action(
    'firm_terms.published', 'firm_terms', _id, _reason,
    jsonb_build_object('version', _t.version)
  );
end;
$$;

-- 5. Acknowledgment now checks the version against the published one (replaces migration 049).
--    A firm that submits an old version is refused and must reload the page.
create or replace function public.firm_acknowledge_terms(
  _firm_id uuid,
  _version text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (_firm_id in (select public.my_firm_ids())) then
    raise exception 'Not authorised for this firm' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.firm_terms
    where status = 'published' and version = btrim(_version)
  ) then
    raise exception 'These terms are no longer current. Reload the page and read the latest version.';
  end if;

  update public.legal_firms
  set terms_version = btrim(_version),
      terms_acknowledged_at = now()
  where id = _firm_id
    and terms_version is distinct from btrim(_version);

  if found then
    perform public.log_admin_action(
      'legal_firm.terms_acknowledged', 'legal_firm', _firm_id, null,
      jsonb_build_object('terms_version', btrim(_version))
    );
  end if;
end;
$$;

-- 6. Function privileges.
revoke execute on function public.get_published_firm_terms() from public, anon;
revoke execute on function public.super_admin_list_firm_terms() from public, anon;
revoke execute on function public.super_admin_create_firm_terms(text, text[], text) from public, anon;
revoke execute on function public.super_admin_publish_firm_terms(uuid, text) from public, anon;
grant execute on function public.get_published_firm_terms() to authenticated;
grant execute on function public.super_admin_list_firm_terms() to authenticated;
grant execute on function public.super_admin_create_firm_terms(text, text[], text) to authenticated;
grant execute on function public.super_admin_publish_firm_terms(uuid, text) to authenticated;