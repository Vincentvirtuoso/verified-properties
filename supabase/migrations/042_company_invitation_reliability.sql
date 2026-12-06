-- Rate-limit invitation sends and eligibility lookups without exposing the
-- counters or adding a second invitation-delivery system.
create table public.company_invite_rate_limits (
  user_id uuid not null references public.profiles(id) on delete cascade,
  action text not null check (action in ('create', 'eligibility')),
  window_started_at timestamptz not null,
  attempt_count integer not null check (attempt_count > 0),
  primary key (user_id, action)
);

alter table public.company_invite_rate_limits enable row level security;
revoke all on public.company_invite_rate_limits from public, anon, authenticated, service_role;

create or replace function public.consume_company_invite_rate_limit(p_action text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz;
  v_window interval;
  v_limit integer;
  v_attempt_count integer;
begin
  if v_user_id is null then
    return false;
  end if;

  if p_action = 'create' then
    v_window := interval '1 hour';
    v_limit := 10;
  elsif p_action = 'eligibility' then
    v_window := interval '1 hour';
    v_limit := 30;
  else
    raise exception 'Invalid invitation rate-limit action';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':company-invite:' || p_action, 0)
  );
  v_now := pg_catalog.clock_timestamp();

  insert into public.company_invite_rate_limits as current_limit (
    user_id, action, window_started_at, attempt_count
  ) values (v_user_id, p_action, v_now, 1)
  on conflict (user_id, action) do update
  set window_started_at = case
        when current_limit.window_started_at <= v_now - v_window then v_now
        else current_limit.window_started_at
      end,
      attempt_count = case
        when current_limit.window_started_at <= v_now - v_window then 1
        else current_limit.attempt_count + 1
      end
  returning attempt_count into v_attempt_count;

  return v_attempt_count <= v_limit;
end;
$$;

revoke all on function public.consume_company_invite_rate_limit(text)
  from public, anon, authenticated, service_role;

-- Keep the existing send-time eligibility rules authoritative while limiting
-- account-eligibility probing by a company manager.
create or replace function public.check_company_invite_eligibility(
  p_company_id uuid,
  p_email text
)
returns text
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_email text := lower(trim(p_email));
  v_target_id uuid;
  v_target_roles public.user_role[];
  v_target_company uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to check invitations' using errcode = '42501';
  end if;

  if not public.has_company_permission(p_company_id, 'manage_members') then
    raise exception 'You do not have permission to invite members' using errcode = '42501';
  end if;

  if not public.consume_company_invite_rate_limit('eligibility') then
    return 'rate_limited';
  end if;

  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    return 'invalid_email';
  end if;

  if exists (
    select 1
    from public.company_members m
    join public.profiles p on p.id = m.user_id
    where m.company_id = p_company_id and lower(p.email) = v_email
  ) then
    return 'already_on_team';
  end if;

  select p.id, p.roles, p.company_id
    into v_target_id, v_target_roles, v_target_company
  from auth.users u
  join public.profiles p on p.id = u.id
  where lower(u.email) = v_email;

  if v_target_id is null then
    return 'no_account';
  end if;

  if 'agent'::public.user_role = any(coalesce(v_target_roles, '{}'::public.user_role[])) then
    return 'agent';
  end if;

  if v_target_company is not null
     or 'company'::public.user_role = any(coalesce(v_target_roles, '{}'::public.user_role[]))
     or exists (select 1 from public.company_members m where m.user_id = v_target_id) then
    return 'already_in_company';
  end if;

  if exists (
    select 1 from public.company_registrations r
    where r.user_id = v_target_id
      and r.status = 'docs_submitted'::public.company_reg_status
  ) then
    return 'pending_application';
  end if;

  return 'ok';
end;
$$;

revoke all on function public.check_company_invite_eligibility(uuid, text)
  from public, anon, service_role;
grant execute on function public.check_company_invite_eligibility(uuid, text)
  to authenticated;

-- Preserve migration 028's creation and eligibility checks, adding a
-- per-authenticated-user send limit before a token or invitation row is made.
create or replace function public.create_company_invitation(
  p_company_id uuid,
  p_email text,
  p_role text,
  p_permissions text[]
)
returns text
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_caller uuid := auth.uid();
  v_perms jsonb;
  v_grant jsonb;
  v_email text := lower(trim(p_email));
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_is_admin boolean;
  v_target_id uuid;
  v_target_roles public.user_role[];
  v_target_company uuid;
begin
  if v_caller is null then
    raise exception 'Sign in to invite members' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.companies c
    where c.id = p_company_id
      and c.verification_status = 'verified'::public.verification_status
  ) then
    raise exception 'Partnership approval is required before inviting members' using errcode = '42501';
  end if;

  if not public.has_company_permission(p_company_id, 'manage_members') then
    raise exception 'You do not have permission to invite members' using errcode = '42501';
  end if;

  if not public.consume_company_invite_rate_limit('create') then
    raise exception 'Too many invitation emails. Try again later'
      using errcode = 'P0001', hint = 'rate_limited';
  end if;

  v_perms := public.company_permissions(p_company_id, v_caller);

  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'Enter a valid email address';
  end if;

  v_is_admin := exists (
    select 1 from public.company_members m
    where m.company_id = p_company_id
      and m.user_id = v_caller
      and m.role = 'admin'::public.company_member_role
  );

  if p_role = 'admin' then
    if not v_is_admin then
      raise exception 'Only company admins can invite other admins' using errcode = '42501';
    end if;
    v_grant := jsonb_build_array('manage_listings', 'manage_members', 'view_analytics');
  elsif p_role = 'member' then
    v_grant := to_jsonb(coalesce(p_permissions, '{}'::text[]));
    if jsonb_array_length(v_grant) = 0 then
      raise exception 'Choose at least one permission';
    end if;
    if exists (
      select 1 from jsonb_array_elements_text(v_grant) g(value)
      where g.value not in ('manage_listings', 'manage_members', 'view_analytics')
         or not (v_perms ? g.value)
    ) then
      raise exception 'You can only grant valid permissions you have' using errcode = '42501';
    end if;
  else
    raise exception 'Invalid role';
  end if;

  if exists (
    select 1
    from public.company_members m
    join public.profiles p on p.id = m.user_id
    where m.company_id = p_company_id and lower(p.email) = v_email
  ) then
    raise exception 'This person is already on the team';
  end if;

  select p.id, p.roles, p.company_id
    into v_target_id, v_target_roles, v_target_company
  from auth.users u
  join public.profiles p on p.id = u.id
  where lower(u.email) = v_email;

  if v_target_id is not null then
    if 'agent'::public.user_role = any(coalesce(v_target_roles, '{}'::public.user_role[])) then
      raise exception 'Agent accounts cannot join a company team'
        using errcode = '42501', hint = 'agent';
    end if;

    if v_target_company is not null
       or 'company'::public.user_role = any(coalesce(v_target_roles, '{}'::public.user_role[]))
       or exists (select 1 from public.company_members m where m.user_id = v_target_id) then
      raise exception 'That person already belongs to a company'
        using errcode = '42501', hint = 'already_in_company';
    end if;

    if exists (
      select 1 from public.company_registrations r
      where r.user_id = v_target_id
        and r.status = 'docs_submitted'::public.company_reg_status
    ) then
      raise exception 'That person has a partnership application under review'
        using errcode = '42501', hint = 'pending_application';
    end if;
  end if;

  insert into public.company_invitations (
    company_id, email, role, permissions, token_hash, invited_by, expires_at
  ) values (
    p_company_id,
    v_email,
    p_role,
    v_grant,
    encode(extensions.digest(v_token, 'sha256'), 'hex'),
    v_caller,
    now() + interval '7 days'
  )
  on conflict (company_id, email)
    where accepted_at is null and revoked_at is null
  do update set
    role = excluded.role,
    permissions = excluded.permissions,
    token_hash = excluded.token_hash,
    invited_by = excluded.invited_by,
    expires_at = excluded.expires_at,
    created_at = now();

  return v_token;
end;
$$;

revoke all on function public.create_company_invitation(uuid, text, text, text[])
  from public, anon, service_role;
grant execute on function public.create_company_invitation(uuid, text, text, text[])
  to authenticated;

-- Restore the machine-readable failure hints expected by the invite page while
-- retaining the verified-company, confirmed-email, and profile-lock checks.
create or replace function public.accept_company_invitation(p_token text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_inv public.company_invitations;
  v_email text;
  v_confirmed timestamptz;
  v_company_status public.verification_status;
  v_current uuid;
  v_roles public.user_role[];
begin
  if v_caller is null then
    raise exception 'Sign in to accept this invitation'
      using errcode = '42501', hint = 'signed_out';
  end if;

  select * into v_inv
  from public.company_invitations
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  for update;

  if not found then
    raise exception 'This invitation link is not valid' using hint = 'not_found';
  end if;
  if v_inv.revoked_at is not null then
    raise exception 'This invitation was cancelled' using hint = 'revoked';
  end if;
  if v_inv.accepted_at is not null then
    raise exception 'This invitation has already been used' using hint = 'used';
  end if;
  if v_inv.expires_at <= now() then
    raise exception 'This invitation has expired' using hint = 'expired';
  end if;

  select c.verification_status
    into v_company_status
  from public.companies c
  where c.id = v_inv.company_id
  for share;

  if not found
     or v_company_status is distinct from 'verified'::public.verification_status
     or exists (
       select 1 from public.account_suspensions s
       where s.subject_type = 'company' and s.subject_id = v_inv.company_id
     ) then
    raise exception 'Invitations require a verified, non-suspended company'
      using errcode = '42501';
  end if;

  select lower(u.email), u.email_confirmed_at
    into v_email, v_confirmed
  from auth.users u
  where u.id = v_caller;

  select p.company_id, p.roles
    into v_current, v_roles
  from public.profiles p
  where p.id = v_caller
  for update;

  if not found then
    raise exception 'User profile not found'
      using errcode = '42501', hint = 'profile_missing';
  end if;
  if v_confirmed is null then
    raise exception 'Confirm your email address before accepting this invitation'
      using hint = 'unconfirmed';
  end if;
  if v_email is distinct from v_inv.email then
    raise exception 'This invitation was sent to a different email address'
      using hint = 'wrong_email', detail = v_inv.email;
  end if;
  if exists (
    select 1 from public.company_registrations r
    where r.user_id = v_caller
      and r.status = 'docs_submitted'::public.company_reg_status
  ) then
    raise exception 'Your partnership application is under review'
      using errcode = '42501', hint = 'pending_application';
  end if;
  if 'agent'::public.user_role = any(coalesce(v_roles, '{}'::public.user_role[])) then
    raise exception 'Agent accounts cannot join a company team'
      using errcode = '42501', hint = 'agent';
  end if;
  if v_current is not null
     or 'company'::public.user_role = any(coalesce(v_roles, '{}'::public.user_role[]))
     or exists (
       select 1 from public.company_members m where m.user_id = v_caller
     ) then
    raise exception 'Your account already belongs to a company'
      using errcode = '42501', hint = 'already_in_company';
  end if;

  insert into public.company_members (company_id, user_id, role, permissions)
  values (
    v_inv.company_id,
    v_caller,
    v_inv.role::public.company_member_role,
    v_inv.permissions
  );

  update public.profiles p
  set company_id = v_inv.company_id,
      company_role = v_inv.role::public.company_member_role,
      roles = array(
        select distinct role_value
        from unnest(
          coalesce(p.roles, array['viewer'::public.user_role])
          || array['company'::public.user_role]
        ) as role_value
      ),
      active_role = 'company'::public.user_role
  where p.id = v_caller;

  update public.company_invitations
  set accepted_at = now(), accepted_by = v_caller
  where id = v_inv.id;

  return v_inv.company_id;
end;
$$;

revoke all on function public.accept_company_invitation(text)
  from public, anon, service_role;
grant execute on function public.accept_company_invitation(text)
  to authenticated;
