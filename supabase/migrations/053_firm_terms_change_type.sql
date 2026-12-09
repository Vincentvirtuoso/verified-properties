-- 1. Record the change type on each version. Existing rows default to material, the safer choice.
alter table public.firm_terms
  add column if not exists change_type text not null default 'material'
    check (change_type in ('minor', 'material'));

-- 2. Create a draft, now with a change type.
drop function if exists public.super_admin_create_firm_terms(text, text[], text);

create or replace function public.super_admin_create_firm_terms(
  _version     text,
  _body        text[],
  _change_type text,
  _reason      text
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
  if _change_type not in ('minor', 'material') then
    raise exception 'Change type must be minor or material';
  end if;
  if coalesce(btrim(_reason), '') = '' then
    raise exception 'A reason is required';
  end if;

  insert into public.firm_terms (version, body, change_type, status, created_by)
  values (btrim(_version), _body, _change_type, 'draft', auth.uid())
  returning id into _id;

  perform public.log_admin_action(
    'firm_terms.draft_created', 'firm_terms', _id, _reason,
    jsonb_build_object('version', btrim(_version), 'change_type', _change_type)
  );
  return _id;
exception
  when unique_violation then
    raise exception 'A version with that label already exists';
end;
$$;

-- 3. Publish. A material version pauses every firm that has accepted anything earlier.
drop function if exists public.super_admin_publish_firm_terms(uuid, text);

create or replace function public.super_admin_publish_firm_terms(
  _id     uuid,
  _reason text
) returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  _t      public.firm_terms;
  _paused int := 0;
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

  update public.firm_terms set status = 'retired' where status = 'published';

  update public.firm_terms
  set status = 'published', published_by = auth.uid(), published_at = now()
  where id = _id;

  if _t.change_type = 'material' then
    -- Count first: these are the listed firms that will be taken off the directory.
    select count(*)::int into _paused from public.legal_firms where status = 'listed';

    -- Clear every firm's acceptance. Listed firms drop to draft in the same step,
    -- which keeps the listing rule (045) satisfied.
    update public.legal_firms
    set terms_acknowledged_at = null,
        terms_version = null,
        status = case when status = 'listed' then 'draft' else status end
    where terms_acknowledged_at is not null;
  end if;

  perform public.log_admin_action(
    'firm_terms.published', 'firm_terms', _id, _reason,
    jsonb_build_object(
      'version', _t.version,
      'change_type', _t.change_type,
      'paused_firms', _paused
    )
  );

  return _paused;
end;
$$;

-- 4. Function privileges for the new signatures.
revoke execute on function public.super_admin_create_firm_terms(text, text[], text, text) from public, anon;
revoke execute on function public.super_admin_publish_firm_terms(uuid, text) from public, anon;
grant execute on function public.super_admin_create_firm_terms(text, text[], text, text) to authenticated;
grant execute on function public.super_admin_publish_firm_terms(uuid, text) to authenticated;