-- Affil Homes foundation for LEXTRACK identity linking, legal context,
-- purchase-clearance references, and private enquiry call history.
-- External identity and clearance assertions must be verified by a trusted
-- server adapter before service_role writes any confirmed state.

create table public.external_identity_link_challenges (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider = 'lextrack'),
  affil_user_id uuid not null references public.profiles(id) on delete cascade,
  challenge_hash text not null unique check (challenge_hash ~ '^[a-f0-9]{64}$'),
  status text not null default 'pending'
    check (status in ('pending', 'consumed', 'expired', 'cancelled')),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'consumed') = (consumed_at is not null))
);
create index external_identity_link_challenges_user_idx
  on public.external_identity_link_challenges (affil_user_id, created_at desc);
create index external_identity_link_challenges_expiry_idx
  on public.external_identity_link_challenges (expires_at) where status = 'pending';
alter table public.external_identity_link_challenges enable row level security;
revoke all on public.external_identity_link_challenges from public, anon, authenticated;
grant all on public.external_identity_link_challenges to service_role;
grant select on public.external_identity_link_challenges to authenticated;
create policy "Users read their own external link challenges"
  on public.external_identity_link_challenges for select to authenticated
  using (affil_user_id = (select auth.uid()));

create table public.external_identity_links (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider = 'lextrack'),
  affil_user_id uuid not null references public.profiles(id) on delete restrict,
  external_subject uuid not null,
  status text not null default 'active' check (status in ('active', 'revoked')),
  linked_at timestamptz not null default now(),
  revoked_at timestamptz,
  source_challenge_id uuid not null unique
    references public.external_identity_link_challenges(id) on delete restrict,
  assertion_issuer text not null,
  assertion_audience text not null,
  assertion_id text not null,
  assertion_verified_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, affil_user_id),
  unique (provider, external_subject),
  unique (provider, assertion_id),
  check ((status = 'revoked') = (revoked_at is not null))
);
create index external_identity_links_active_user_idx
  on public.external_identity_links (affil_user_id) where status = 'active';
alter table public.external_identity_links enable row level security;
revoke all on public.external_identity_links from public, anon, authenticated;
grant all on public.external_identity_links to service_role;
grant select on public.external_identity_links to authenticated;
create policy "Users read their own external identity links"
  on public.external_identity_links for select to authenticated
  using (affil_user_id = (select auth.uid()));

create table public.external_identity_link_audit (
  id bigint generated always as identity primary key,
  provider text not null check (provider = 'lextrack'),
  affil_user_id uuid references public.profiles(id) on delete set null,
  external_subject uuid,
  challenge_id uuid references public.external_identity_link_challenges(id) on delete set null,
  link_id uuid references public.external_identity_links(id) on delete set null,
  event text not null check (event in
    ('challenge_created', 'link_confirmed', 'link_rejected', 'link_revoked', 'relink_rejected')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.external_identity_link_audit enable row level security;
revoke all on public.external_identity_link_audit from public, anon, authenticated;
grant all on public.external_identity_link_audit to service_role;

create or replace function public.prevent_integration_audit_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Integration audit records are append-only' using errcode = '42501';
end;
$$;
revoke all on function public.prevent_integration_audit_mutation() from public, anon, authenticated;
create trigger external_identity_link_audit_append_only
  before update or delete on public.external_identity_link_audit
  for each row execute function public.prevent_integration_audit_mutation();

-- Called only after the Edge Function's external assertion adapter validates
-- issuer, audience, subject, challenge, signature, and assertion replay ID.
create or replace function public.confirm_external_identity_link(
  p_challenge_id uuid,
  p_external_subject uuid,
  p_issuer text,
  p_audience text,
  p_assertion_id text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_challenge public.external_identity_link_challenges;
  v_link_id uuid;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     or auth.uid() is not null then
    raise exception 'service_role_required' using errcode = '42501';
  end if;
  if p_external_subject is null or nullif(btrim(p_issuer), '') is null
     or nullif(btrim(p_audience), '') is null or nullif(btrim(p_assertion_id), '') is null then
    raise exception 'invalid_verified_assertion' using errcode = '22023';
  end if;

  select * into v_challenge
  from public.external_identity_link_challenges
  where id = p_challenge_id and provider = 'lextrack'
  for update;
  if not found or v_challenge.status <> 'pending' or v_challenge.expires_at <= now() then
    raise exception 'challenge_expired_or_used' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.external_identity_links l
    where l.provider = 'lextrack'
      and (l.affil_user_id = v_challenge.affil_user_id or l.external_subject = p_external_subject)
  ) then
    insert into public.external_identity_link_audit
      (provider, affil_user_id, external_subject, challenge_id, event)
    values ('lextrack', v_challenge.affil_user_id, p_external_subject, p_challenge_id, 'relink_rejected');
    raise exception 'identity_already_linked' using errcode = '23505';
  end if;

  insert into public.external_identity_links
    (provider, affil_user_id, external_subject, source_challenge_id,
     assertion_issuer, assertion_audience, assertion_id, assertion_verified_at)
  values
    ('lextrack', v_challenge.affil_user_id, p_external_subject, p_challenge_id,
     btrim(p_issuer), btrim(p_audience), btrim(p_assertion_id), now())
  returning id into v_link_id;

  update public.external_identity_link_challenges
  set status = 'consumed', consumed_at = now()
  where id = p_challenge_id;
  insert into public.external_identity_link_audit
    (provider, affil_user_id, external_subject, challenge_id, link_id, event)
  values
    ('lextrack', v_challenge.affil_user_id, p_external_subject, p_challenge_id, v_link_id, 'link_confirmed');
  return v_link_id;
end;
$$;
revoke all on function public.confirm_external_identity_link(uuid, uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.confirm_external_identity_link(uuid, uuid, text, text, text)
  to service_role;
create table public.lextrack_clearance_verifications (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'lextrack' check (provider = 'lextrack'),
  property_id uuid not null references public.properties(id) on delete restrict,
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  transaction_id uuid not null references public.transactions(id) on delete restrict,
  inquiry_id uuid references public.inquiries(id) on delete restrict,
  case_id uuid not null,
  decision_id uuid not null,
  decision_version integer not null check (decision_version > 0),
  decision text not null check (decision in ('approved', 'denied', 'pending', 'revoked')),
  issued_at timestamptz not null,
  expires_at timestamptz,
  verified_at timestamptz not null,
  issuer text not null,
  audience text not null,
  assertion_id text not null unique,
  audit_reference text not null,
  payload_hash text not null check (payload_hash ~ '^[a-f0-9]{64}$'),
  verifier text not null,
  created_at timestamptz not null default now()
);
create index lextrack_clearance_context_idx
  on public.lextrack_clearance_verifications
    (property_id, buyer_id, seller_id, transaction_id, decision_version desc);
alter table public.lextrack_clearance_verifications enable row level security;
revoke all on public.lextrack_clearance_verifications from public, anon, authenticated;
grant all on public.lextrack_clearance_verifications to service_role;

create table public.lextrack_context_access_audit (
  id bigint generated always as identity primary key,
  requester_id uuid references public.profiles(id) on delete set null,
  external_link_id uuid references public.external_identity_links(id) on delete set null,
  property_id uuid references public.properties(id) on delete set null,
  transaction_id uuid references public.transactions(id) on delete set null,
  outcome text not null check (outcome in ('allowed', 'denied', 'not_found', 'error')),
  request_id uuid not null,
  created_at timestamptz not null default now()
);
alter table public.lextrack_context_access_audit enable row level security;
revoke all on public.lextrack_context_access_audit from public, anon, authenticated;
grant all on public.lextrack_context_access_audit to service_role;
create trigger lextrack_context_access_audit_append_only
  before update or delete on public.lextrack_context_access_audit
  for each row execute function public.prevent_integration_audit_mutation();

-- Call history is written only by trusted server functions. Files themselves
-- remain in private storage; only private object paths/metadata are retained.
create table public.enquiry_calls (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null unique references public.inquiries(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  status text not null default 'pending'
    check (status in ('pending', 'skipped', 'in_progress', 'completed', 'failed')),
  skip_reason text,
  channel text check (channel in ('browser', 'phone')),
  room_name text unique,
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  summary text,
  transcript_metadata jsonb,
  recording_bucket text,
  recording_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((recording_bucket is null) = (recording_path is null)),
  check (recording_bucket is null or recording_bucket = 'enquiry-call-recordings')
);
create index enquiry_calls_buyer_idx on public.enquiry_calls (buyer_id, created_at desc);
create index enquiry_calls_seller_idx on public.enquiry_calls (seller_id, created_at desc);
alter table public.enquiry_calls enable row level security;
revoke all on public.enquiry_calls from public, anon, authenticated;
grant select on public.enquiry_calls to authenticated;
grant all on public.enquiry_calls to service_role;
create policy "Enquiry participants read their call history"
  on public.enquiry_calls for select to authenticated
  using (
    buyer_id = (select auth.uid())
    or seller_id = (select auth.uid())
    or exists (
      select 1 from public.properties p
      where p.id = (select i.listing_id from public.inquiries i where i.id = inquiry_id)
        and p.owner_type = 'company'
        and public.can_manage_company_enquiries(
          (select cm.company_id from public.company_members cm where cm.user_id = p.owner_id limit 1)
        )
    )
  );

-- The initiating Edge Function creates the call row from authenticated enquiry
-- participants; the service role owns insert/update. This trigger prevents a
-- compromised caller from changing the inquiry or participant binding.
create or replace function public.guard_enquiry_call_identity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_buyer uuid;
  v_seller uuid;
begin
  select i.viewer_id, i.assigned_cs_agent into v_buyer, v_seller
  from public.inquiries i where i.id = new.inquiry_id;
  if v_buyer is null or v_seller is null
     or new.buyer_id is distinct from v_buyer
     or new.seller_id is distinct from v_seller then
    raise exception 'Call participants must match the enquiry' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (
    new.inquiry_id is distinct from old.inquiry_id
    or new.buyer_id is distinct from old.buyer_id
    or new.seller_id is distinct from old.seller_id
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'Call identity fields are immutable' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.guard_enquiry_call_identity() from public, anon, authenticated;
create trigger enquiry_calls_identity_guard
  before insert or update on public.enquiry_calls
  for each row execute function public.guard_enquiry_call_identity();

create or replace function public.create_enquiry_call_record()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.enquiry_calls (inquiry_id, buyer_id, seller_id, status)
  values (new.id, new.viewer_id, new.assigned_cs_agent, 'pending')
  on conflict (inquiry_id) do nothing;
  return null;
end;
$$;
revoke all on function public.create_enquiry_call_record() from public, anon, authenticated;
create trigger inquiries_create_call_record
  after insert on public.inquiries
  for each row execute function public.create_enquiry_call_record();
insert into public.enquiry_calls (inquiry_id, buyer_id, seller_id, status)
select i.id, i.viewer_id, i.assigned_cs_agent, 'pending'
from public.inquiries i
where i.assigned_cs_agent is not null
on conflict (inquiry_id) do nothing;

insert into storage.buckets (id, name, public)
values ('enquiry-call-recordings', 'enquiry-call-recordings', false)
on conflict (id) do nothing;

-- A browser user cannot mark a property sold. Sale finalization remains blocked
-- until an approved LEXTRACK signature verifier and server-only completion RPC
-- are installed. Existing trusted server-side moderation remains available.
create or replace function public.prevent_client_property_sale()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_clearance_exists boolean;
begin
  if tg_op = 'INSERT' and new.status = 'sold'::public.property_status then
    raise exception 'A new property cannot start in sold status'
      using errcode = '42501', hint = 'legal_clearance_required';
  end if;
  if tg_op = 'UPDATE'
     and new.status = 'sold'::public.property_status
     and old.status is distinct from new.status then
    if current_user in ('authenticated', 'anon') or auth.uid() is not null then
      raise exception 'Property sale completion requires verified legal clearance'
        using errcode = '42501', hint = 'legal_clearance_required';
    end if;

    select exists (
      select 1
      from public.lextrack_clearance_verifications c
      join public.transactions t
        on t.id = c.transaction_id and t.listing_id = c.property_id
      join public.inquiries i
        on i.id = t.inquiry_id and i.listing_id = c.property_id
      where c.property_id = new.id
        and c.seller_id = new.owner_id
        and c.buyer_id = i.viewer_id
        and c.decision = 'approved'
        and c.issued_at <= now()
        and c.verified_at <= now()
        and (c.expires_at is null or c.expires_at > now())
        and (c.inquiry_id is null or c.inquiry_id = t.inquiry_id)
        and not exists (
          select 1 from public.lextrack_clearance_verifications newer
          where newer.property_id = c.property_id
            and newer.transaction_id = c.transaction_id
            and (
              newer.decision_version > c.decision_version
              or (newer.decision_version = c.decision_version and newer.created_at > c.created_at)
            )
        )
    ) into v_clearance_exists;
    if not v_clearance_exists then
      raise exception 'Property sale completion requires verified legal clearance'
        using errcode = '42501', hint = 'legal_clearance_required';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_client_property_sale() from public, anon, authenticated;
create trigger properties_sale_completion_guard
  before insert or update of status on public.properties
  for each row execute function public.prevent_client_property_sale();

comment on table public.external_identity_link_challenges is
  'One-time, user-bound LEXTRACK link challenges. Confirmation requires a verified external assertion.';
comment on table public.lextrack_clearance_verifications is
  'Server-verified LEXTRACK clearance assertion references; never client writable.';
comment on table public.enquiry_calls is
  'Private AI call history; server-written and visible only to authorized enquiry participants.';
