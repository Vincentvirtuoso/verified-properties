\set ON_ERROR_STOP 1
-- Run only against an isolated local database after migrations 001 through 042.
-- Invitation RPCs are called directly, so this never sends real email.
begin;

-- Bootstrap test identities and a verified company without invoking the real
-- partnership-approval workflow. Triggers are restored before assertions.
set local session_replication_role = replica;
insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data) values
 ('bada0000-0000-0000-0000-000000000010','owner@invite.test',now(),'{}'),
 ('bada0000-0000-0000-0000-000000000011','member@invite.test',now(),'{}'),
 ('bada0000-0000-0000-0000-000000000012','existing@invite.test',now(),'{}'),
 ('bada0000-0000-0000-0000-000000000014','other@invite.test',now(),'{}'),
 ('bada0000-0000-0000-0000-000000000015','different@invite.test',now(),'{}');

insert into public.profiles(id, email, name, is_email_verified) values
 ('bada0000-0000-0000-0000-000000000010','owner@invite.test','Owner',true),
 ('bada0000-0000-0000-0000-000000000011','member@invite.test','Member',true),
 ('bada0000-0000-0000-0000-000000000012','existing@invite.test','Existing',true),
 ('bada0000-0000-0000-0000-000000000014','other@invite.test','Other',true),
 ('bada0000-0000-0000-0000-000000000015','different@invite.test','Different',true);

insert into public.companies(
  id, name, slug, type, contact_email, verification_status, owner_id
) values (
  'bada0000-0000-0000-0000-000000000099',
  'Invite Test Co', 'invite-test-co', 'developer', 'owner@invite.test',
  'verified', 'bada0000-0000-0000-0000-000000000010'
);

insert into public.company_members(company_id, user_id, role, permissions) values
 ('bada0000-0000-0000-0000-000000000099','bada0000-0000-0000-0000-000000000010','admin','[]'),
 ('bada0000-0000-0000-0000-000000000099','bada0000-0000-0000-0000-000000000011','member','["manage_listings"]');
set local session_replication_role = origin;

set local role authenticated;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000010';

-- Authorized creation stores a hash, not the raw token, and grants the chosen
-- role and permission only after acceptance.
select public.create_company_invitation(
  'bada0000-0000-0000-0000-000000000099',
  'existing@invite.test', 'member', array['manage_listings']
) as accepted_token \gset
select set_config('affilhomes.test_token', :'accepted_token', true);
do $$
declare v_count integer;
begin
  select count(*) into v_count from public.company_invitations
  where company_id='bada0000-0000-0000-0000-000000000099'
    and email='existing@invite.test';
  if v_count <> 1 then raise exception 'Expected one invitation record'; end if;
  if exists (
    select 1 from public.company_invitations
    where email='existing@invite.test' and token_hash=''
  ) then raise exception 'Unexpected empty invitation token hash'; end if;
  if not exists (
    select 1 from public.company_invitations
    where email='existing@invite.test'
      and token_hash=encode(
        extensions.digest(current_setting('affilhomes.test_token'),'sha256'),'hex'
      )
  ) then raise exception 'Invitation token was not stored as its SHA-256 hash'; end if;
end;
$$;

-- Invalid roles and a member without manage_members are denied.
do $$
declare v_rejected boolean := false;
begin
  begin
    perform public.create_company_invitation(
      'bada0000-0000-0000-0000-000000000099',
      'invalid-role@invite.test', 'owner', array[]::text[]
    );
  exception when others then v_rejected := true;
  end;
  if not v_rejected then raise exception 'Invalid invitation role was accepted'; end if;
end;
$$;

set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000011';
do $$
declare v_rejected boolean := false;
begin
  begin
    perform public.create_company_invitation(
      'bada0000-0000-0000-0000-000000000099',
      'unauthorized@invite.test', 'member', array['manage_listings']
    );
  exception when insufficient_privilege then v_rejected := true;
  end;
  if not v_rejected then raise exception 'Unauthorized user created an invitation'; end if;
end;
$$;
select 'T1 member cannot probe eligibility (expect 42501)'
where not public.has_company_permission(
  'bada0000-0000-0000-0000-000000000099', 'manage_members'
);
do $$
declare v_rejected boolean := false;
begin
  begin
    perform public.check_company_invite_eligibility(
      'bada0000-0000-0000-0000-000000000099','someone@invite.test'
    );
  exception when insufficient_privilege then v_rejected := true;
  end;
  if not v_rejected then raise exception 'Unauthorized user probed invite eligibility'; end if;
end;
$$;

-- Invitation rows are not writable through direct client table access.
do $$
declare v_rejected boolean := false;
begin
  begin
    update public.company_invitations set role='admin'
    where email='existing@invite.test';
  exception when insufficient_privilege then v_rejected := true;
  end;
  if not v_rejected then raise exception 'Direct invitation update unexpectedly succeeded'; end if;
end;
$$;

reset role;
select id as revoked_id from public.company_invitations
where email='existing@invite.test' \gset
set local role authenticated;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000010';

-- Existing, confirmed users can accept. Membership role and permissions match
-- the invitation, and the token is single-use.
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000012';
select public.accept_company_invitation(:'accepted_token');
select set_config('affilhomes.test_token', :'accepted_token', true);
do $$
declare v_role text; v_permissions jsonb;
begin
  select m.role::text, m.permissions into v_role, v_permissions
  from public.company_members m
  where m.user_id='bada0000-0000-0000-0000-000000000012'
    and m.company_id='bada0000-0000-0000-0000-000000000099';
  if v_role <> 'member' or v_permissions <> '["manage_listings"]'::jsonb then
    raise exception 'Accepted membership role or permissions did not match the invitation';
  end if;
end;
$$;
do $$
declare v_hint text; v_rejected boolean := false;
begin
  begin
    perform public.accept_company_invitation(current_setting('affilhomes.test_token'));
  exception when others then
    get stacked diagnostics v_hint = pg_exception_hint;
    v_rejected := true;
  end;
  if not v_rejected or v_hint <> 'used' then
    raise exception 'Accepted invitation was reusable or returned the wrong error';
  end if;
end;
$$;

-- New users remain blocked until Supabase Auth confirms their email (the OTP
-- flow updates email_confirmed_at); afterward the same token can be accepted.
reset role;
set local role authenticated;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000010';
select public.create_company_invitation(
  'bada0000-0000-0000-0000-000000000099',
  'new-user@invite.test', 'member', array['manage_listings']
) as new_token \gset
reset role;
insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data)
values ('bada0000-0000-0000-0000-000000000013','new-user@invite.test',null,'{"name":"New User"}');
set local role authenticated;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000013';
select set_config('affilhomes.test_token', :'new_token', true);
do $$
declare v_hint text; v_rejected boolean := false;
begin
  begin
    perform public.accept_company_invitation(current_setting('affilhomes.test_token'));
  exception when others then
    get stacked diagnostics v_hint = pg_exception_hint;
    v_rejected := true;
  end;
  if not v_rejected or v_hint <> 'unconfirmed' then
    raise exception 'Unconfirmed user was not rejected';
  end if;
end;
$$;
reset role;
update auth.users set email_confirmed_at=now()
where id='bada0000-0000-0000-0000-000000000013';
set local role authenticated;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000013';
select public.accept_company_invitation(:'new_token');

-- A token for another email cannot be accepted by a different authenticated user.
reset role;
set local role authenticated;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000010';
select public.create_company_invitation(
  'bada0000-0000-0000-0000-000000000099',
  'not-this-user@invite.test', 'member', array['manage_listings']
) as wrong_email_token \gset
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000015';
select set_config('affilhomes.test_token', :'wrong_email_token', true);
do $$
declare v_hint text; v_rejected boolean := false;
begin
  begin
    perform public.accept_company_invitation(current_setting('affilhomes.test_token'));
  exception when others then
    get stacked diagnostics v_hint = pg_exception_hint;
    v_rejected := true;
  end;
  if not v_rejected or v_hint <> 'wrong_email' then
    raise exception 'Wrong-email acceptance was not rejected';
  end if;
end;
$$;

-- Expiration and revocation are checked before membership creation.
reset role;
set local role authenticated;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000010';
select public.create_company_invitation(
  'bada0000-0000-0000-0000-000000000099',
  'expired@invite.test', 'member', array['manage_listings']
) as expired_token \gset
reset role;
update public.company_invitations
set expires_at=now()-interval '1 minute'
where token_hash=encode(extensions.digest(:'expired_token','sha256'),'hex');
set local role authenticated;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000015';
select set_config('affilhomes.test_token', :'expired_token', true);
do $$
declare v_hint text; v_rejected boolean := false;
begin
  begin
    perform public.accept_company_invitation(current_setting('affilhomes.test_token'));
  exception when others then
    get stacked diagnostics v_hint = pg_exception_hint;
    v_rejected := true;
  end;
  if not v_rejected or v_hint <> 'expired' then
    raise exception 'Expired invitation was not rejected';
  end if;
end;
$$;

reset role;
set local role authenticated;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000010';
select public.create_company_invitation(
  'bada0000-0000-0000-0000-000000000099',
  'revoked@invite.test', 'member', array['manage_listings']
) as revoked_token \gset
reset role;
select id as revoked_invitation_id from public.company_invitations
where email='revoked@invite.test' \gset
set local role authenticated;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000011';
select set_config('affilhomes.test_invite_id', :'revoked_invitation_id', true);
do $$
declare v_rejected boolean := false;
begin
  begin
    perform public.revoke_company_invitation(
      current_setting('affilhomes.test_invite_id')::uuid
    );
  exception when others then v_rejected := true;
  end;
  if not v_rejected then raise exception 'Unauthorized user revoked an invitation'; end if;
end;
$$;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000010';
select public.revoke_company_invitation(:'revoked_invitation_id');
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000015';
select set_config('affilhomes.test_token', :'revoked_token', true);
do $$
declare v_hint text; v_rejected boolean := false;
begin
  begin
    perform public.accept_company_invitation(current_setting('affilhomes.test_token'));
  exception when others then
    get stacked diagnostics v_hint = pg_exception_hint;
    v_rejected := true;
  end;
  if not v_rejected or v_hint <> 'revoked' then
    raise exception 'Revoked invitation was not rejected';
  end if;
end;
$$;

-- Resending the same address updates the existing pending row instead of
-- creating duplicates; only the newest raw token is accepted.
reset role;
set local role authenticated;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000010';
select public.create_company_invitation(
  'bada0000-0000-0000-0000-000000000099',
  'other@invite.test', 'member', array['manage_listings']
) as duplicate_old_token \gset
select public.create_company_invitation(
  'bada0000-0000-0000-0000-000000000099',
  'other@invite.test', 'member', array['view_analytics']
) as duplicate_latest_token \gset
reset role;
do $$
declare v_count integer;
begin
  select count(*) into v_count from public.company_invitations
  where company_id='bada0000-0000-0000-0000-000000000099'
    and email='other@invite.test'
    and accepted_at is null and revoked_at is null;
  if v_count <> 1 then raise exception 'Resend created duplicate invitation rows'; end if;
end;
$$;
set local role authenticated;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000014';
select set_config('affilhomes.test_token', :'duplicate_old_token', true);
do $$
declare v_hint text; v_rejected boolean := false;
begin
  begin
    perform public.accept_company_invitation(current_setting('affilhomes.test_token'));
  exception when others then
    get stacked diagnostics v_hint = pg_exception_hint;
    v_rejected := true;
  end;
  if not v_rejected or v_hint <> 'not_found' then
    raise exception 'Resend did not invalidate the previous token';
  end if;
end;
$$;
select public.accept_company_invitation(:'duplicate_latest_token');
do $$
declare v_permissions jsonb;
begin
  select m.permissions into v_permissions
  from public.company_members m
  where m.user_id='bada0000-0000-0000-0000-000000000014'
    and m.company_id='bada0000-0000-0000-0000-000000000099';
  if v_permissions <> '["view_analytics"]'::jsonb then
    raise exception 'The latest invitation permissions were not applied';
  end if;
end;
$$;

-- Rate limits are separate for invitation sends and eligibility checks.
reset role;
delete from public.company_invite_rate_limits
where user_id='bada0000-0000-0000-0000-000000000010';
set local role authenticated;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000010';
do $$
declare i integer; v_hint text; v_rejected boolean := false;
begin
  for i in 1..10 loop
    perform public.create_company_invitation(
      'bada0000-0000-0000-0000-000000000099',
      pg_catalog.format('bulk-%s@invite.test',i), 'member', array['manage_listings']
    );
  end loop;
  begin
    perform public.create_company_invitation(
      'bada0000-0000-0000-0000-000000000099',
      'bulk-over-limit@invite.test', 'member', array['manage_listings']
    );
  exception when others then
    get stacked diagnostics v_hint = pg_exception_hint;
    v_rejected := true;
  end;
  if not v_rejected or v_hint <> 'rate_limited' then
    raise exception 'Invitation send limit was not enforced';
  end if;
end;
$$;

reset role;
delete from public.company_invite_rate_limits
where user_id='bada0000-0000-0000-0000-000000000010' and action='eligibility';
set local role authenticated;
set local request.jwt.claim.sub='bada0000-0000-0000-0000-000000000010';
do $$
declare i integer; v_result text;
begin
  for i in 1..30 loop
    v_result := public.check_company_invite_eligibility(
      'bada0000-0000-0000-0000-000000000099',
      pg_catalog.format('probe-%s@invite.test',i)
    );
    if v_result <> 'no_account' then
      raise exception 'Unexpected invite eligibility result: %',v_result;
    end if;
  end loop;
  v_result := public.check_company_invite_eligibility(
    'bada0000-0000-0000-0000-000000000099','probe-over-limit@invite.test'
  );
  if v_result <> 'rate_limited' then
    raise exception 'Eligibility check limit was not enforced';
  end if;
end;
$$;

rollback;
