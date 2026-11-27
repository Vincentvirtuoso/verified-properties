create table if not exists public.marketing_invites (
  id          uuid primary key default gen_random_uuid(),
  email       text not null check (email = lower(btrim(email))),
  role        text not null check (role in ('partner', 'management')),
  invited_by  uuid references auth.users(id) on delete set null,
  invited_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '7 days',
  claimed_at  timestamptz,
  claimed_by  uuid references auth.users(id) on delete set null,
  revoked_at  timestamptz,
  revoked_by  uuid references auth.users(id) on delete set null
);

-- Only one live invite per email, so re-inviting doesn't stack up.
create unique index if not exists marketing_invites_one_live
  on public.marketing_invites (email)
  where claimed_at is null and revoked_at is null;

alter table public.marketing_invites enable row level security;
revoke all on public.marketing_invites from anon, authenticated;

-- 2. Active grants.
create table if not exists public.marketing_access (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null check (role in ('partner', 'management')),
  granted_by  uuid references auth.users(id) on delete set null,
  granted_at  timestamptz not null default now(),
  revoked_by  uuid references auth.users(id) on delete set null,
  revoked_at  timestamptz
);

create unique index if not exists marketing_access_one_active
  on public.marketing_access (user_id, role)
  where revoked_at is null;

alter table public.marketing_access enable row level security;

drop policy if exists "users read own marketing access" on public.marketing_access;
create policy "users read own marketing access"
  on public.marketing_access for select to authenticated
  using (user_id = auth.uid());

revoke all on public.marketing_access from anon, authenticated;
grant select on public.marketing_access to authenticated;

-- 3. Layout check. Management passes partner checks too. Suspended accounts never pass.
create or replace function public.has_marketing_role(_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and not public.is_suspended(auth.uid())
    and exists (
      select 1 from public.marketing_access ma
      where ma.user_id = auth.uid()
        and ma.revoked_at is null
        and (ma.role = _role or (_role = 'partner' and ma.role = 'management'))
    );
$$;

-- 4. Super admin invites a person who has no account yet.
--    Refuses any email that already has an account.
create or replace function public.super_admin_invite_marketing_access(
  _email  text,
  _role   text,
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
  if _role not in ('partner', 'management') then
    raise exception 'Invalid role';
  end if;
  if coalesce(btrim(_reason), '') = '' then
    raise exception 'A reason is required';
  end if;
  if _clean is null or _clean = '' then
    raise exception 'An email is required';
  end if;
  if exists (select 1 from auth.users where lower(email) = _clean) then
    raise exception 'This email already has an account. Marketing access is for new accounts only.';
  end if;

  insert into public.marketing_invites (email, role, invited_by)
  values (_clean, _role, auth.uid())
  returning id into _id;

  perform public.log_admin_action(
    'marketing_invite.created', 'marketing_invite', _id, _reason,
    jsonb_build_object('role', _role)
  );
  return _id;
exception
  when unique_violation then
    raise exception 'There is already a live invite for this email';
end;
$$;

-- 5. Super admin cancels a pending invite before it's claimed.
create or replace function public.super_admin_revoke_marketing_invite(
  _invite_id uuid,
  _reason    text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.has_role(auth.uid(), 'super_admin') and public.is_active_platform_admin(auth.uid())) then
    raise exception 'Super admins only' using errcode = '42501';
  end if;
  if coalesce(btrim(_reason), '') = '' then
    raise exception 'A reason is required';
  end if;

  update public.marketing_invites
  set revoked_at = now(), revoked_by = auth.uid()
  where id = _invite_id and claimed_at is null and revoked_at is null;

  if not found then
    raise exception 'No pending invite with that id';
  end if;

  perform public.log_admin_action(
    'marketing_invite.revoked', 'marketing_invite', _invite_id, _reason
  );
end;
$$;

-- 6. Super admin removes an active grant. Takes effect on the next request.
create or replace function public.super_admin_revoke_marketing_access(
  _access_id uuid,
  _reason    text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.has_role(auth.uid(), 'super_admin') and public.is_active_platform_admin(auth.uid())) then
    raise exception 'Super admins only' using errcode = '42501';
  end if;
  if coalesce(btrim(_reason), '') = '' then
    raise exception 'A reason is required';
  end if;

  update public.marketing_access
  set revoked_at = now(), revoked_by = auth.uid()
  where id = _access_id and revoked_at is null;

  if not found then
    raise exception 'No active grant with that id';
  end if;

  perform public.log_admin_action(
    'marketing_access.revoked', 'marketing_access', _access_id, _reason
  );
end;
$$;

-- 7. Called by the marketing app after the invitee signs in.
--    Turns their pending invite into a grant. Matches on the verified email of the signed-in account.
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
    insert into public.marketing_access (user_id, role, granted_by)
    values (_uid, _inv.role, _inv.invited_by)
    on conflict do nothing;

    update public.marketing_invites
    set claimed_at = now(), claimed_by = _uid
    where id = _inv.id;

    _count := _count + 1;
  end loop;

  return _count;
end;
$$;

-- 8. Function privileges.
revoke execute on function public.has_marketing_role(text) from public, anon;
revoke execute on function public.super_admin_invite_marketing_access(text, text, text) from public, anon;
revoke execute on function public.super_admin_revoke_marketing_invite(uuid, text) from public, anon;
revoke execute on function public.super_admin_revoke_marketing_access(uuid, text) from public, anon;
revoke execute on function public.claim_marketing_invites() from public, anon;

grant execute on function public.has_marketing_role(text) to authenticated;
grant execute on function public.claim_marketing_invites() to authenticated;