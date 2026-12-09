create or replace function public.super_admin_create_firm(
  _name           text,
  _slug           text,
  _practice_areas text[],
  _city           text,
  _state          text,
  _contact_email  text,
  _reason         text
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

  insert into public.legal_firms (
    name, slug, practice_areas, city, state, status, internal_contact_email, created_by
  )
  values (
    btrim(_name),
    lower(btrim(_slug)),
    coalesce(_practice_areas, '{}'),
    nullif(btrim(_city), ''),
    nullif(btrim(_state), ''),
    'draft',
    nullif(lower(btrim(_contact_email)), ''),
    auth.uid()
  )
  returning id into _id;

  perform public.log_admin_action(
    'legal_firm.created', 'legal_firm', _id, _reason,
    jsonb_build_object('name', btrim(_name))
  );
  return _id;
exception
  when unique_violation then
    raise exception 'A firm with that slug already exists';
end;
$$;

-- 2. Move a firm between draft, listed and suspended.
--    Listing needs terms acknowledged (045) and verification (040). Both are checked here.
create or replace function public.super_admin_set_firm_status(
  _firm_id uuid,
  _status  text,
  _reason  text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _f public.legal_firms;
begin
  if not (public.has_role(auth.uid(), 'super_admin') and public.is_active_platform_admin(auth.uid())) then
    raise exception 'Super admins only' using errcode = '42501';
  end if;
  if _status not in ('draft', 'listed', 'suspended') then
    raise exception 'Invalid status';
  end if;
  if coalesce(btrim(_reason), '') = '' then
    raise exception 'A reason is required';
  end if;

  select * into _f from public.legal_firms where id = _firm_id;
  if _f.id is null then
    raise exception 'Not found';
  end if;

  if _status = 'listed' then
    if _f.verification_status <> 'verified' then
      raise exception 'Verify the firm before listing it';
    end if;
    if _f.terms_acknowledged_at is null then
      raise exception 'The firm must acknowledge the terms before it can be listed';
    end if;
  end if;

  update public.legal_firms set status = _status where id = _firm_id;

  perform public.log_admin_action(
    'legal_firm.status.' || _status, 'legal_firm', _firm_id, _reason,
    jsonb_build_object('from', _f.status)
  );
end;
$$;

-- 3. Admin list: every firm with the stage it has reached.
create or replace function public.super_admin_list_firms()
returns table (
  id                   uuid,
  name                 text,
  slug                 text,
  practice_areas       text[],
  city                 text,
  state                text,
  status               text,
  verification_status  text,
  terms_acknowledged   boolean,
  staff_count          int,
  created_at           timestamptz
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
  select
    f.id,
    f.name::text,
    f.slug::text,
    f.practice_areas,
    f.city::text,
    f.state::text,
    f.status::text,
    f.verification_status::text,
    (f.terms_acknowledged_at is not null),
    (select count(*)::int from public.marketing_access ma
       where ma.firm_id = f.id and ma.revoked_at is null),
    f.created_at
  from public.legal_firms f
  order by f.created_at desc;
end;
$$;

-- 4. Function privileges.
revoke execute on function public.super_admin_create_firm(text, text, text[], text, text, text, text) from public, anon;
revoke execute on function public.super_admin_set_firm_status(uuid, text, text) from public, anon;
revoke execute on function public.super_admin_list_firms() from public, anon;
grant execute on function public.super_admin_create_firm(text, text, text[], text, text, text, text) to authenticated;
grant execute on function public.super_admin_set_firm_status(uuid, text, text) to authenticated;
grant execute on function public.super_admin_list_firms() to authenticated;