-- 1. Invites and grants can carry a firm for the firm role.
alter table public.marketing_invites
  add column if not exists firm_id uuid references public.legal_firms(id) on delete cascade;

alter table public.marketing_access
  add column if not exists firm_id uuid references public.legal_firms(id) on delete cascade;

alter table public.marketing_invites drop constraint if exists marketing_invites_role_check;
alter table public.marketing_invites add constraint marketing_invites_role_check
  check (role in ('partner', 'management', 'firm'));

alter table public.marketing_invites drop constraint if exists marketing_invites_firm_matches_role;
alter table public.marketing_invites add constraint marketing_invites_firm_matches_role
  check ((role = 'firm') = (firm_id is not null));

alter table public.marketing_access drop constraint if exists marketing_access_role_check;
alter table public.marketing_access add constraint marketing_access_role_check
  check (role in ('partner', 'management', 'firm'));

alter table public.marketing_access drop constraint if exists marketing_access_firm_matches_role;
alter table public.marketing_access add constraint marketing_access_firm_matches_role
  check ((role = 'firm') = (firm_id is not null));

-- 2. Super admin invites a firm's staff member. The firm must exist and not be suspended.
create or replace function public.super_admin_invite_firm_access(
  _email  text,
  _firm_id uuid,
  _reason text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  _clean text := lower(btrim(_email));
  _id    uuid;
begin
  if not (public.has_role(auth.uid(), 'super_admin') and public.is_active_platform_admin(auth.uid())) then
    raise exception 'Super admins only' using errcode = '42501';
  end if;
  if coalesce(btrim(_reason), '') = '' then
    raise exception 'A reason is required';
  end if;
  if _clean is null or _clean = '' then
    raise exception 'An email is required';
  end if;
  if not exists (select 1 from public.legal_firms where id = _firm_id and status <> 'suspended') then
    raise exception 'Firm not found or suspended';
  end if;
  if exists (select 1 from auth.users where lower(email) = _clean) then
    raise exception 'This email already has an account. Firm access is for new accounts only.';
  end if;

  insert into public.marketing_invites (email, role, firm_id, invited_by)
  values (_clean, 'firm', _firm_id, auth.uid())
  returning id into _id;

  perform public.log_admin_action(
    'marketing_invite.created', 'marketing_invite', _id, _reason,
    jsonb_build_object('role', 'firm', 'firm_id', _firm_id)
  );
  return _id;
exception
  when unique_violation then
    raise exception 'There is already a live invite for this email';
end;
$$;

-- 3. Claim now carries the firm through to the grant.
create or replace function public.claim_marketing_invites()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  _uid   uuid := auth.uid();
  _email text;
  _count int := 0;
  _inv   public.marketing_invites;
begin
  if _uid is null then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  if public.is_suspended(_uid) then
    return 0;
  end if;

  select lower(email) into _email
  from auth.users
  where id = _uid and email_confirmed_at is not null;

  if _email is null then
    return 0;
  end if;

  for _inv in
    select * from public.marketing_invites
    where email = _email
      and claimed_at is null
      and revoked_at is null
      and expires_at > now()
  loop
    insert into public.marketing_access (user_id, role, firm_id, granted_by)
    values (_uid, _inv.role, _inv.firm_id, _inv.invited_by)
    on conflict do nothing;

    update public.marketing_invites
    set claimed_at = now(), claimed_by = _uid
    where id = _inv.id;

    _count := _count + 1;
  end loop;

  return _count;
end;
$$;

-- 4. The firms a signed-in user belongs to, through an active firm grant.
create or replace function public.my_firm_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select ma.firm_id
  from public.marketing_access ma
  where ma.user_id = auth.uid()
    and ma.role = 'firm'
    and ma.revoked_at is null
    and not public.is_suspended(auth.uid());
$$;

-- 5. Firm staff can read their own firm's record, and nothing else in legal_firms.
drop policy if exists "firm staff read own firm" on public.legal_firms;
create policy "firm staff read own firm"
  on public.legal_firms for select to authenticated
  using (id in (select public.my_firm_ids()));

-- 6. Firm staff record that the firm has accepted the current terms.
--    This unblocks listing: a firm can't be listed without it (migration 045).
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
  if coalesce(btrim(_version), '') = '' then
    raise exception 'A terms version is required';
  end if;

  -- Re-acknowledging the same version does nothing, so the original timestamp is kept.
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

-- 7. Function privileges.
revoke execute on function public.super_admin_invite_firm_access(text, uuid, text) from public, anon;
revoke execute on function public.my_firm_ids() from public, anon;
revoke execute on function public.firm_acknowledge_terms(uuid, text) from public, anon;
grant execute on function public.super_admin_invite_firm_access(text, uuid, text) to authenticated;
grant execute on function public.my_firm_ids() to authenticated;
grant execute on function public.firm_acknowledge_terms(uuid, text) to authenticated;