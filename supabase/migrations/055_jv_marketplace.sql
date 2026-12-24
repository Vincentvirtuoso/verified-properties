-- 055_jv_marketplace.sql
-- JV requests, responses, reveals, threads, one-time subscriptions, Paystack purchase intents.
-- Clients reach data only through security definer RPCs. Direct table access is revoked.
-- jv_messages has a participant-only SELECT policy so realtime can broadcast to participants.

begin;

/* ---------- Plans ---------- */

create table if not exists public.jv_plans (
  id text primary key check (id in ('weekly', 'monthly', 'yearly')),
  name text not null,
  amount_kobo bigint not null check (amount_kobo > 0),
  duration_days integer not null check (duration_days > 0)
);

insert into public.jv_plans (id, name, amount_kobo, duration_days) values
  ('weekly',  'Weekly',  1000000,  7),
  ('monthly', 'Monthly', 4000000,  30),
  ('yearly',  'Yearly',  44000000, 365)
on conflict (id) do update
  set name = excluded.name,
      amount_kobo = excluded.amount_kobo,
      duration_days = excluded.duration_days;

/* ---------- Requests ---------- */

create table if not exists public.jv_requests (
  id uuid primary key default gen_random_uuid(),
  poster_id uuid not null references public.profiles(id) on delete restrict,
  poster_company_id uuid references public.companies(id) on delete restrict,
  area text not null check (length(btrim(area)) between 2 and 120),
  request_type text not null check (request_type in ('Land partnership', 'Project co-funding', 'Joint development', 'Other')),
  budget_min numeric not null check (budget_min > 0),
  budget_max numeric not null,
  strategy_preference text not null check (strategy_preference in ('equity_partnership', 'revenue_share', 'co_development', 'developer_financed')),
  description text not null check (length(btrim(description)) between 30 and 5000),
  status text not null default 'open' check (status in ('open', 'matched', 'closed', 'withdrawn')),
  created_at timestamptz not null default now(),
  edited_at timestamptz,                 -- set on edits only; drives the cooldown
  status_changed_at timestamptz,
  check (budget_max >= budget_min)
);

create index if not exists jv_requests_open_idx on public.jv_requests (status, created_at desc);
create index if not exists jv_requests_poster_idx on public.jv_requests (poster_id);

/* ---------- Responses, reveals, messages ---------- */

create table if not exists public.jv_responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.jv_requests(id) on delete cascade,
  subscriber_id uuid not null references public.profiles(id) on delete restrict,
  subscriber_company_id uuid references public.companies(id) on delete restrict,
  message text not null check (length(btrim(message)) between 1 and 2000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (request_id, subscriber_id)
);

create index if not exists jv_responses_subscriber_idx on public.jv_responses (subscriber_id);

create table if not exists public.jv_reveals (
  response_id uuid primary key references public.jv_responses(id) on delete cascade,
  request_id uuid not null references public.jv_requests(id) on delete cascade,
  revealed_at timestamptz not null default now()
);

create table if not exists public.jv_messages (
  id uuid primary key default gen_random_uuid(),
  response_id uuid not null references public.jv_responses(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete restrict,
  content text not null check (length(btrim(content)) between 1 and 2000),
  sent_at timestamptz not null default now()
);

create index if not exists jv_messages_thread_idx on public.jv_messages (response_id, sent_at);

/* ---------- Subscriptions and purchase intents ---------- */

create table if not exists public.jv_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_type text not null check (owner_type in ('agent', 'company')),
  owner_id uuid not null,                -- profiles.id for agents, companies.id for companies
  plan_id text not null references public.jv_plans(id),
  amount_kobo bigint not null,
  purchased_by uuid not null references public.profiles(id),
  paystack_reference text not null unique,
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists jv_subscriptions_owner_idx on public.jv_subscriptions (owner_type, owner_id, expires_at desc);

create table if not exists public.jv_purchase_intents (
  reference text primary key,
  owner_type text not null check (owner_type in ('agent', 'company')),
  owner_id uuid not null,
  plan_id text not null references public.jv_plans(id),
  amount_kobo bigint not null,
  purchased_by uuid not null references public.profiles(id),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

/* ---------- Helpers ---------- */

-- Verified identity and active role. Verified posters get the "Verified poster" label.
create or replace function public.jv_viewer_is_verified(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles p
    left join public.companies c on c.id = p.company_id
    where p.id = p_user
      and p.is_email_verified
      and p.deleted_at is null
      and (
        (p.active_role = 'agent' and p.agent_profile->>'verificationStatus' = 'verified')
        or (p.active_role = 'company' and c.verification_status = 'verified')
      )
  );
$$;

-- Active subscription for the user, either their own (agent) or any company they belong to.
create or replace function public.jv_has_access(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.jv_viewer_is_verified(p_user) and exists (
    select 1
    from public.jv_subscriptions s
    where s.expires_at > now()
      and (
        (s.owner_type = 'agent' and s.owner_id = p_user)
        or (s.owner_type = 'company' and s.owner_id in (
              select m.company_id from public.company_members m where m.user_id = p_user))
      )
  );
$$;

-- Same rule as billing elsewhere: company owner, or admin with manage_billing.
create or replace function public.jv_can_manage_billing(p_user uuid, p_owner_type text, p_owner_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when p_owner_type = 'agent' then p_owner_id = p_user
    when p_owner_type = 'company' then
      exists (select 1 from public.companies c where c.id = p_owner_id and c.owner_id = p_user)
      or exists (
        select 1 from public.company_members m
        where m.company_id = p_owner_id
          and m.user_id = p_user
          and m.role = 'admin'
          and m.permissions @> '["manage_billing"]'::jsonb
      )
    else false
  end;
$$;

-- Used by the messages RLS policy. Participants only, accepted threads only.
create or replace function public.jv_is_thread_participant(p_response_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.jv_responses s
    join public.jv_requests q on q.id = s.request_id
    where s.id = p_response_id
      and s.status = 'accepted'
      and (q.poster_id = auth.uid() or s.subscriber_id = auth.uid())
  );
$$;

/* ---------- Request RPCs (poster) ---------- */

create or replace function public.jv_create_request(
  p_area text,
  p_request_type text,
  p_budget_min numeric,
  p_budget_max numeric,
  p_strategy text,
  p_description text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_company uuid;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select case when p.active_role = 'company' then p.company_id end
    into v_company
  from public.profiles p
  where p.id = v_uid;

  insert into public.jv_requests (
    poster_id, poster_company_id, area, request_type, budget_min, budget_max,
    strategy_preference, description
  ) values (
    v_uid, v_company, btrim(p_area), p_request_type, p_budget_min, p_budget_max,
    p_strategy, btrim(p_description)
  ) returning id into v_id;

  return v_id;
end $$;

create or replace function public.jv_update_request(
  p_id uuid,
  p_area text,
  p_request_type text,
  p_budget_min numeric,
  p_budget_max numeric,
  p_strategy text,
  p_description text
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_req public.jv_requests;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_req from public.jv_requests where id = p_id for update;
  if not found or v_req.poster_id <> v_uid then raise exception 'not_found'; end if;
  if v_req.status <> 'open' then raise exception 'request_not_open'; end if;
  if v_req.edited_at is not null and v_req.edited_at > now() - interval '5 hours' then
    raise exception 'edit_cooldown';
  end if;

  update public.jv_requests
     set area = btrim(p_area),
         request_type = p_request_type,
         budget_min = p_budget_min,
         budget_max = p_budget_max,
         strategy_preference = p_strategy,
         description = btrim(p_description),
         edited_at = now()
   where id = p_id;
end $$;

create or replace function public.jv_set_request_status(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_req public.jv_requests;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_status not in ('closed', 'withdrawn') then raise exception 'invalid_status'; end if;

  select * into v_req from public.jv_requests where id = p_id for update;
  if not found or v_req.poster_id <> v_uid then raise exception 'not_found'; end if;
  if v_req.status in ('closed', 'withdrawn') then raise exception 'request_already_closed'; end if;

  update public.jv_requests
     set status = p_status, status_changed_at = now()
   where id = p_id;
end $$;

create or replace function public.jv_list_my_requests()
returns setof jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  return query
  select jsonb_build_object(
    'id', r.id,
    'area', r.area,
    'requestType', r.request_type,
    'budgetMin', r.budget_min,
    'budgetMax', r.budget_max,
    'strategyPreference', r.strategy_preference,
    'description', r.description,
    'status', r.status,
    'createdAt', r.created_at,
    'updatedAt', r.edited_at,
    'nextEditAt', r.edited_at + interval '5 hours',
    'posterVerified', public.jv_viewer_is_verified(r.poster_id),
    'responses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'message', s.message,
        'status', s.status,
        'createdAt', s.created_at,
        'contact', case when s.status = 'accepted'
                        then jsonb_build_object('name', sp.name, 'email', sp.email, 'phone', sp.phone)
                   end
      ) order by s.created_at)
      from public.jv_responses s
      join public.profiles sp on sp.id = s.subscriber_id
      where s.request_id = r.id
    ), '[]'::jsonb)
  )
  from public.jv_requests r
  where r.poster_id = v_uid
  order by r.created_at desc;
end $$;

/* ---------- Subscriber RPCs ---------- */

create or replace function public.jv_list_open_requests()
returns setof jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not public.jv_has_access(v_uid) then raise exception 'subscription_required'; end if;

  return query
  select jsonb_build_object(
    'id', r.id,
    'posterLabel', case when public.jv_viewer_is_verified(r.poster_id)
                        then 'Verified poster' else 'Unverified poster' end,
    'area', r.area,
    'requestType', r.request_type,
    'budgetMin', r.budget_min,
    'budgetMax', r.budget_max,
    'strategyPreference', r.strategy_preference,
    'description', r.description,
    'createdAt', r.created_at,
    'alreadyResponded', exists (
      select 1 from public.jv_responses s
      where s.request_id = r.id and s.subscriber_id = v_uid)
  )
  from public.jv_requests r
  where r.status = 'open'
    and r.poster_id <> v_uid
    and (r.poster_company_id is null or r.poster_company_id not in (
          select m.company_id from public.company_members m where m.user_id = v_uid))
  order by r.created_at desc;
end $$;

create or replace function public.jv_respond(p_request_id uuid, p_message text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_req public.jv_requests;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not public.jv_has_access(v_uid) then raise exception 'subscription_required'; end if;

  select * into v_req from public.jv_requests where id = p_request_id for update;
  if not found then raise exception 'not_found'; end if;
  if v_req.poster_id = v_uid then raise exception 'own_request'; end if;
  if v_req.poster_company_id is not null and exists (
       select 1 from public.company_members m
       where m.company_id = v_req.poster_company_id and m.user_id = v_uid) then
    raise exception 'same_company';
  end if;
  if v_req.status <> 'open' then raise exception 'request_not_open'; end if;
  if exists (select 1 from public.jv_responses s
             where s.request_id = p_request_id and s.subscriber_id = v_uid) then
    raise exception 'already_responded';
  end if;

  insert into public.jv_responses (request_id, subscriber_id, subscriber_company_id, message)
  values (
    p_request_id,
    v_uid,
    (select m.company_id from public.company_members m where m.user_id = v_uid limit 1),
    btrim(p_message)
  )
  returning id into v_id;

  return v_id;
end $$;

/* ---------- Poster decisions on responses ---------- */

create or replace function public.jv_accept_response(p_response_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_resp public.jv_responses;
  v_req public.jv_requests;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_resp from public.jv_responses where id = p_response_id for update;
  if not found then raise exception 'not_found'; end if;

  select * into v_req from public.jv_requests where id = v_resp.request_id for update;
  if v_req.poster_id <> v_uid then raise exception 'not_poster'; end if;
  if v_req.status <> 'open' then raise exception 'request_not_open'; end if;
  if v_resp.status <> 'pending' then raise exception 'response_not_pending'; end if;

  update public.jv_responses
     set status = 'accepted', responded_at = now()
   where id = p_response_id;

  insert into public.jv_reveals (response_id, request_id) values (p_response_id, v_req.id);

  update public.jv_requests
     set status = 'matched', status_changed_at = now()
   where id = v_req.id;
end $$;

create or replace function public.jv_decline_response(p_response_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_resp public.jv_responses;
  v_poster uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_resp from public.jv_responses where id = p_response_id for update;
  if not found then raise exception 'not_found'; end if;

  select q.poster_id into v_poster from public.jv_requests q where q.id = v_resp.request_id;
  if v_poster <> v_uid then raise exception 'not_poster'; end if;
  if v_resp.status <> 'pending' then raise exception 'response_not_pending'; end if;

  update public.jv_responses set status = 'declined', responded_at = now() where id = p_response_id;
end $$;

-- Explicit poster action after a match. Accepting never auto-declines the rest.
create or replace function public.jv_decline_other_responses(p_request_id uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_req public.jv_requests;
  v_count integer;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_req from public.jv_requests where id = p_request_id for update;
  if not found or v_req.poster_id <> v_uid then raise exception 'not_found'; end if;
  if v_req.status <> 'matched' then raise exception 'accept_first'; end if;

  update public.jv_responses
     set status = 'declined', responded_at = now()
   where request_id = p_request_id and status = 'pending';

  get diagnostics v_count = row_count;
  return v_count;
end $$;

/* ---------- Threads ---------- */

create or replace function public.jv_list_my_threads()
returns setof jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  -- No subscription check here: lapsed subscribers keep their accepted threads.
  return query
  with t as (
    select
      s.id as response_id,
      q.request_type,
      q.area,
      q.status as request_status,
      case when q.poster_id = v_uid then sp.name else pp.name end as counterpart_name,
      lm.content as last_content,
      coalesce(lm.sent_at, s.responded_at, s.created_at) as last_at
    from public.jv_responses s
    join public.jv_requests q on q.id = s.request_id
    join public.profiles sp on sp.id = s.subscriber_id
    join public.profiles pp on pp.id = q.poster_id
    left join lateral (
      select m.content, m.sent_at
      from public.jv_messages m
      where m.response_id = s.id
      order by m.sent_at desc
      limit 1
    ) lm on true
    where s.status = 'accepted'
      and (q.poster_id = v_uid or s.subscriber_id = v_uid)
  )
  select jsonb_build_object(
    'id', t.response_id,
    'requestTitle', t.request_type || ' · ' || t.area,
    'counterpartName', t.counterpart_name,
    'lastMessagePreview', left(coalesce(t.last_content, 'No messages yet'), 80),
    'lastActivityAt', t.last_at,
    'readOnly', (t.request_status in ('closed', 'withdrawn') or t.last_at < now() - interval '90 days'),
    'readOnlyReason', case
      when t.request_status in ('closed', 'withdrawn') then 'request_closed'
      when t.last_at < now() - interval '90 days' then 'inactive'
    end
  )
  from t
  order by t.last_at desc;
end $$;

create or replace function public.jv_get_thread(p_response_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  s public.jv_responses;
  q public.jv_requests;
  v_other public.profiles;
  v_last timestamptz;
  v_reason text := null;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into s from public.jv_responses where id = p_response_id;
  if not found or s.status <> 'accepted' then raise exception 'not_found'; end if;

  select * into q from public.jv_requests where id = s.request_id;
  if q.poster_id <> v_uid and s.subscriber_id <> v_uid then raise exception 'not_participant'; end if;

  select * into v_other from public.profiles
   where id = case when q.poster_id = v_uid then s.subscriber_id else q.poster_id end;

  select coalesce(max(m.sent_at), s.responded_at, s.created_at) into v_last
    from public.jv_messages m where m.response_id = s.id;

  if q.status in ('closed', 'withdrawn') then v_reason := 'request_closed';
  elsif v_last < now() - interval '90 days' then v_reason := 'inactive';
  end if;

  return jsonb_build_object(
    'id', s.id,
    'requestTitle', q.request_type || ' · ' || q.area,
    'counterpart', jsonb_build_object('name', v_other.name, 'email', v_other.email, 'phone', v_other.phone),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'text', m.content,
        'sentAt', m.sent_at,
        'isMine', m.sender_id = v_uid,
        'senderName', p.name
      ) order by m.sent_at)
      from public.jv_messages m
      join public.profiles p on p.id = m.sender_id
      where m.response_id = s.id
    ), '[]'::jsonb),
    'readOnly', v_reason is not null,
    'readOnlyReason', v_reason
  );
end $$;

create or replace function public.jv_send_message(p_response_id uuid, p_content text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  s public.jv_responses;
  q public.jv_requests;
  v_last timestamptz;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into s from public.jv_responses where id = p_response_id;
  if not found or s.status <> 'accepted' then raise exception 'not_found'; end if;

  select * into q from public.jv_requests where id = s.request_id;
  if q.poster_id <> v_uid and s.subscriber_id <> v_uid then raise exception 'not_participant'; end if;

  select coalesce(max(m.sent_at), s.responded_at, s.created_at) into v_last
    from public.jv_messages m where m.response_id = s.id;

  if q.status in ('closed', 'withdrawn') or v_last < now() - interval '90 days' then
    raise exception 'thread_read_only';
  end if;

  insert into public.jv_messages (response_id, sender_id, content)
  values (p_response_id, v_uid, btrim(p_content))
  returning id into v_id;

  return v_id;
end $$;

/* ---------- Purchase ---------- */

-- Step 1: the app calls this, then the edge function opens Paystack with the reference returned.
create or replace function public.jv_start_purchase(p_owner_type text, p_owner_id uuid, p_plan_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_plan public.jv_plans;
  v_email text;
  v_ref text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not public.jv_viewer_is_verified(v_uid) then raise exception 'not_eligible'; end if;
  if not public.jv_can_manage_billing(v_uid, p_owner_type, p_owner_id) then
    raise exception 'billing_not_allowed';
  end if;

  select * into v_plan from public.jv_plans where id = p_plan_id;
  if not found then raise exception 'invalid_plan'; end if;

  select p.email into v_email from public.profiles p where p.id = v_uid;

  v_ref := 'jv_' || replace(gen_random_uuid()::text, '-', '');

  insert into public.jv_purchase_intents (reference, owner_type, owner_id, plan_id, amount_kobo, purchased_by)
  values (v_ref, p_owner_type, p_owner_id, p_plan_id, v_plan.amount_kobo, v_uid);

  return jsonb_build_object('reference', v_ref, 'amountKobo', v_plan.amount_kobo, 'email', v_email);
end $$;

-- Step 2: the Paystack webhook edge function calls this with the service role.
-- Idempotent on reference. Returns a status string instead of raising, so the
-- mismatch update is not rolled back.
create or replace function public.jv_activate_purchase(p_reference text, p_amount_kobo bigint, p_paid_at timestamptz)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_intent public.jv_purchase_intents;
  v_days integer;
  v_latest timestamptz;
  v_start timestamptz;
begin
  select * into v_intent from public.jv_purchase_intents where reference = p_reference for update;
  if not found then return 'intent_not_found'; end if;
  if v_intent.status = 'paid' then return 'already_paid'; end if;

  if p_amount_kobo <> v_intent.amount_kobo then
    update public.jv_purchase_intents set status = 'failed' where reference = p_reference;
    return 'amount_mismatch';
  end if;

  select duration_days into v_days from public.jv_plans where id = v_intent.plan_id;

  -- Renewal extends from the current expiry, so no paid days are lost.
  select max(s.expires_at) into v_latest
    from public.jv_subscriptions s
   where s.owner_type = v_intent.owner_type and s.owner_id = v_intent.owner_id;

  v_start := greatest(coalesce(v_latest, p_paid_at), p_paid_at);

  insert into public.jv_subscriptions (
    owner_type, owner_id, plan_id, amount_kobo, purchased_by,
    paystack_reference, starts_at, expires_at
  ) values (
    v_intent.owner_type, v_intent.owner_id, v_intent.plan_id, v_intent.amount_kobo, v_intent.purchased_by,
    p_reference, v_start, v_start + make_interval(days => v_days)
  );

  update public.jv_purchase_intents
     set status = 'paid', paid_at = p_paid_at
   where reference = p_reference;

  return 'activated';
end $$;

/* ---------- RLS and grants ---------- */

alter table public.jv_plans enable row level security;
alter table public.jv_requests enable row level security;
alter table public.jv_responses enable row level security;
alter table public.jv_reveals enable row level security;
alter table public.jv_messages enable row level security;
alter table public.jv_subscriptions enable row level security;
alter table public.jv_purchase_intents enable row level security;

create policy "jv plans readable" on public.jv_plans
  for select to authenticated using (true);

create policy "jv messages participants read" on public.jv_messages
  for select to authenticated using (public.jv_is_thread_participant(response_id));

revoke all on public.jv_plans, public.jv_requests, public.jv_responses, public.jv_reveals,
  public.jv_messages, public.jv_subscriptions, public.jv_purchase_intents
  from anon, authenticated;

grant select on public.jv_plans to authenticated;
grant select on public.jv_messages to authenticated;

-- Helpers take arbitrary user ids, so they're not callable by clients directly.
revoke execute on function public.jv_viewer_is_verified(uuid) from public, anon, authenticated;
revoke execute on function public.jv_has_access(uuid) from public, anon, authenticated;
revoke execute on function public.jv_can_manage_billing(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.jv_is_thread_participant(uuid) to authenticated;

-- Webhook only.
revoke execute on function public.jv_activate_purchase(text, bigint, timestamptz) from public, anon, authenticated;
grant execute on function public.jv_activate_purchase(text, bigint, timestamptz) to service_role;

-- Realtime: broadcast jv_messages changes, filtered by the RLS policy above.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'jv_messages'
  ) then
    alter publication supabase_realtime add table public.jv_messages;
  end if;
end $$;

commit;