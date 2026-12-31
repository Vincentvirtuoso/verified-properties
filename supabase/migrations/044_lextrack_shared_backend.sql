-- LEXTRACK shared backend migration for the existing Affil Homes Supabase project.
-- Forward-only consolidation of LEXTRACK migrations 001-021; do not replay those versions in Affil migration history.
-- Additive LEXTRACK tables use lx_ names and share Affil auth.users/profiles/properties/inquiries/transactions.
-- Source files are retained unchanged in the LEXTRACK repository for historical traceability.
-- IMPORTANT: embedded source comments describing a dedicated LEXTRACK project are historical and superseded here.
-- Apply this consolidated migration only to the existing Affil Homes project after verifying prior migration history.
-- Never apply LEXTRACK source migrations 001-021 individually to this shared project.

-- >>> LEXTRACK source migration 001_lextrack_core.sql
-- LEXTRACK schema. Apply only to a dedicated LEXTRACK Supabase project.
-- Does not create, alter, or delete Affil Homes marketplace objects.
create extension if not exists pgcrypto;

create table public.lx_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now()
);
create table public.lx_organizations (
  id uuid primary key default gen_random_uuid(), name text not null,
  kind text not null check (kind in ('company','legal_firm')),
  status text not null default 'pending' check (status in ('pending','approved','suspended','rejected')),
  created_at timestamptz not null default now()
);
create table public.lx_memberships (
  organization_id uuid not null references public.lx_organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('company_admin','firm_admin','lawyer','reviewer','buyer','seller')),
  active boolean not null default true, created_at timestamptz not null default now(),
  primary key (organization_id,user_id)
);
create index lx_memberships_user_idx on public.lx_memberships(user_id,active);
create table public.lx_firms (
  organization_id uuid primary key references public.lx_organizations(id) on delete cascade,
  legal_name text not null, registration_data jsonb not null default '{}'::jsonb,
  application_status text not null default 'submitted' check (application_status in ('submitted','under_review','information_requested','approved','rejected','suspended')),
  approval_expires_at date, contact_email text, contact_phone text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.lx_firm_state_assignments (
  state_code text primary key check (state_code in ('AB','AD','AK','AN','BA','BY','BE','BO','CR','DE','EB','ED','EK','EN','FC','GO','IM','JI','KD','KN','KT','KE','KO','KW','LA','NA','NI','OG','ON','OS','OY','PL','RI','SO','TA','YO','ZA')),
  organization_id uuid references public.lx_firms(organization_id),
  assigned_at timestamptz, assigned_by uuid references auth.users(id),
  check (organization_id is null or assigned_at is not null)
);
create table public.lx_cases (
  id uuid primary key default gen_random_uuid(), case_number text unique not null,
  marketplace_transaction_id text not null unique, marketplace_property_id text not null,
  property_state_code text not null references public.lx_firm_state_assignments(state_code),
  property_snapshot jsonb not null default '{}'::jsonb,
  buyer_user_id uuid references auth.users(id), seller_user_id uuid,
  legal_firm_id uuid references public.lx_firms(organization_id), assigned_lawyer_id uuid references auth.users(id),
  requested_service text not null, status text not null default 'requested' check (status in ('required','requested','awaiting_firm_acceptance','accepted','in_progress','awaiting_documents','awaiting_additional_information','under_investigation','report_draft','awaiting_review','cleared','cleared_with_conditions','not_cleared','disputed','cancelled','expired','not_required')),
  priority text not null default 'normal' check (priority in ('normal','high','urgent')),
  deadline date, quotation_amount numeric(14,2), payment_status text not null default 'not_set' check (payment_status in ('not_set','pending','paid','failed','refunded')),
  report_version integer not null default 0 check (report_version >= 0), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ((status <> 'not_required') or requested_service = 'rental')
);
create index lx_cases_firm_status_idx on public.lx_cases(legal_firm_id,status,created_at desc);
create index lx_cases_buyer_idx on public.lx_cases(buyer_user_id,created_at desc);
create table public.lx_case_events (
  id bigint generated always as identity primary key, case_id uuid not null references public.lx_cases(id) on delete cascade,
  actor_id uuid references auth.users(id), action text not null, from_status text, to_status text,
  metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create index lx_case_events_case_idx on public.lx_case_events(case_id,created_at desc);
create table public.lx_documents (
  id uuid primary key default gen_random_uuid(), case_id uuid references public.lx_cases(id) on delete cascade,
  owner_organization_id uuid references public.lx_organizations(id), uploaded_by uuid not null references auth.users(id),
  bucket_id text not null default 'lextrack-private', object_path text not null unique,
  original_name text not null, mime_type text not null, byte_size bigint not null check(byte_size between 1 and 26214400),
  document_type text not null, version integer not null default 1 check(version > 0), created_at timestamptz not null default now()
);
create table public.lx_reports (
  id uuid primary key default gen_random_uuid(), case_id uuid not null references public.lx_cases(id) on delete cascade,
  version integer not null check(version > 0), status text not null check(status in ('draft','submitted','approved','superseded')),
  bucket_id text not null default 'lextrack-private', object_path text not null unique,
  authored_by uuid not null references auth.users(id), reviewed_by uuid references auth.users(id),
  created_at timestamptz not null default now(), reviewed_at timestamptz, unique(case_id,version)
);
create table public.lx_clearance_decisions (
  id uuid primary key default gen_random_uuid(), case_id uuid not null references public.lx_cases(id),
  outcome text not null check(outcome in ('cleared','cleared_with_conditions','not_cleared')),
  conditions jsonb not null default '[]'::jsonb, conditions_satisfied_at timestamptz,
  approving_lawyer uuid not null references auth.users(id), report_id uuid not null references public.lx_reports(id),
  approved_at timestamptz not null default now(), supersedes uuid references public.lx_clearance_decisions(id),
  decision_note text not null
);
create index lx_clearance_latest_idx on public.lx_clearance_decisions(case_id,approved_at desc);
create table public.lx_condition_reviews (
  id uuid primary key default gen_random_uuid(), conditional_decision_id uuid not null references public.lx_clearance_decisions(id),
  condition_key text not null, evidence_document_ids uuid[] not null check(cardinality(evidence_document_ids)>0),
  accepted boolean not null, reviewed_by uuid not null references auth.users(id), reviewed_at timestamptz not null default now(),
  unique(conditional_decision_id,condition_key)
);

insert into public.lx_firm_state_assignments(state_code) values
 ('AB'),('AD'),('AK'),('AN'),('BA'),('BY'),('BE'),('BO'),('CR'),('DE'),('EB'),('ED'),('EK'),('EN'),('FC'),('GO'),('IM'),('JI'),('KD'),('KN'),('KT'),('KE'),('KO'),('KW'),('LA'),('NA'),('NI'),('OG'),('ON'),('OS'),('OY'),('PL'),('RI'),('SO'),('TA'),('YO'),('ZA');

create or replace function public.lx_is_company_admin() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.lx_memberships m join public.lx_organizations o on o.id=m.organization_id where m.user_id=auth.uid() and m.active and m.role='company_admin' and o.kind='company' and o.status='approved');
$$;
create or replace function public.lx_is_org_member(target_org uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.lx_memberships m where m.organization_id=target_org and m.user_id=auth.uid() and m.active);
$$;
create or replace function public.lx_can_administer_org(target_org uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.lx_memberships m where m.organization_id=target_org and m.user_id=auth.uid() and m.active and m.role in ('firm_admin','reviewer'));
$$;
revoke all on function public.lx_is_company_admin() from public,anon;
revoke all on function public.lx_is_org_member(uuid) from public,anon;
revoke all on function public.lx_can_administer_org(uuid) from public,anon;
grant execute on function public.lx_is_company_admin() to authenticated;
grant execute on function public.lx_is_org_member(uuid) to authenticated;
grant execute on function public.lx_can_administer_org(uuid) to authenticated;
create or replace function public.lx_can_access_case(p_case uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.lx_cases c where c.id=p_case and (
  public.lx_is_company_admin() or c.buyer_user_id=auth.uid() or c.assigned_lawyer_id=auth.uid() or
  exists(select 1 from public.lx_memberships m where m.organization_id=c.legal_firm_id and m.user_id=auth.uid() and m.active and m.role in ('firm_admin','lawyer','reviewer'))
 ));
$$;
revoke all on function public.lx_can_access_case(uuid) from public,anon;
grant execute on function public.lx_can_access_case(uuid) to authenticated;
create or replace function public.lx_valid_transition(old_status text,new_status text) returns boolean language sql immutable as $$
 select (old_status,new_status) in (
 ('requested','awaiting_firm_acceptance'),('requested','accepted'),('requested','cancelled'),
 ('awaiting_firm_acceptance','accepted'),('awaiting_firm_acceptance','cancelled'),
 ('accepted','in_progress'),('accepted','awaiting_documents'),('accepted','cancelled'),
 ('in_progress','awaiting_documents'),('in_progress','awaiting_additional_information'),('in_progress','under_investigation'),
 ('awaiting_documents','in_progress'),('awaiting_documents','under_investigation'),('awaiting_documents','cancelled'),
 ('awaiting_additional_information','in_progress'),('awaiting_additional_information','under_investigation'),('awaiting_additional_information','cancelled'),
 ('under_investigation','report_draft'),('under_investigation','awaiting_documents'),('under_investigation','disputed'),
 ('report_draft','awaiting_review'),('report_draft','under_investigation'),
 ('awaiting_review','cleared'),('awaiting_review','cleared_with_conditions'),('awaiting_review','not_cleared'),('awaiting_review','report_draft'),
 ('cleared_with_conditions','cleared'),('cleared_with_conditions','disputed'),
 ('disputed','under_investigation'),('disputed','not_cleared')
 );
$$;
create or replace function public.lx_guard_case_update() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.status is distinct from old.status and not public.lx_valid_transition(old.status,new.status) then
  raise exception 'Invalid LEXTRACK case transition: % -> %',old.status,new.status using errcode='check_violation';
 end if;
 if new.status in ('cleared','cleared_with_conditions','not_cleared') and new.status is distinct from old.status and current_setting('lextrack.clearance_rpc',true) is distinct from 'on' and current_user <> 'service_role' then
  raise exception 'Clearance outcomes must be recorded through the authorized server-side decision function' using errcode='insufficient_privilege';
 end if;
 new.updated_at=now(); return new;
end; $$;
create trigger lx_case_update_guard before update on public.lx_cases for each row execute function public.lx_guard_case_update();
create or replace function public.lx_audit_case_change() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if tg_op='INSERT' then insert into public.lx_case_events(case_id,actor_id,action,to_status) values(new.id,auth.uid(),'Case created',new.status); return new; end if;
 if new.status is distinct from old.status then insert into public.lx_case_events(case_id,actor_id,action,from_status,to_status) values(new.id,auth.uid(),'Status changed',old.status,new.status); end if;
 return new;
end; $$;
create trigger lx_case_audit after insert or update on public.lx_cases for each row execute function public.lx_audit_case_change();
create or replace function public.lx_guard_report_insert() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if current_user <> 'service_role' and (new.status <> 'draft' or new.authored_by is distinct from auth.uid()) then
  raise exception 'Clients may only create their own draft reports' using errcode='insufficient_privilege';
 end if;
 return new;
end; $$;
create trigger lx_report_insert_guard before insert on public.lx_reports for each row execute function public.lx_guard_report_insert();

-- This is the sole supported path to a final legal decision. Call from a trusted Edge Function.
create or replace function public.lx_review_condition(p_conditional_decision uuid,p_condition_key text,p_evidence_document_ids uuid[],p_accepted boolean)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.lx_clearance_decisions; c public.lx_cases; review_id uuid;
begin
 select * into d from public.lx_clearance_decisions where id=p_conditional_decision and outcome='cleared_with_conditions';
 if not found then raise exception 'Conditional decision not found' using errcode='P0002'; end if;
 select * into c from public.lx_cases where id=d.case_id;
 if c.assigned_lawyer_id is distinct from auth.uid() or not exists(select 1 from public.lx_memberships where organization_id=c.legal_firm_id and user_id=auth.uid() and active and role='reviewer') then
  raise exception 'Only the assigned authorized reviewer may approve condition evidence' using errcode='42501'; end if;
 if p_condition_key is null or not exists(select 1 from jsonb_array_elements(d.conditions) x where x->>'id'=p_condition_key) then
  raise exception 'Condition key is not part of the recorded decision' using errcode='23514'; end if;
 if coalesce(cardinality(p_evidence_document_ids),0)=0 or exists(select 1 from unnest(p_evidence_document_ids) doc_id where not exists(select 1 from public.lx_documents doc where doc.id=doc_id and doc.case_id=c.id)) then
  raise exception 'Evidence must reference documents attached to this case' using errcode='23514'; end if;
 insert into public.lx_condition_reviews(conditional_decision_id,condition_key,evidence_document_ids,accepted,reviewed_by)
 values(d.id,p_condition_key,p_evidence_document_ids,p_accepted,auth.uid())
 on conflict(conditional_decision_id,condition_key) do update set evidence_document_ids=excluded.evidence_document_ids,accepted=excluded.accepted,reviewed_by=excluded.reviewed_by,reviewed_at=now()
 returning id into review_id;
 return review_id;
end; $$;

create or replace function public.lx_record_clearance_decision(p_case uuid,p_outcome text,p_report uuid,p_note text,p_conditions jsonb default '[]'::jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.lx_cases; r public.lx_reports; decision_id uuid; v_conditions jsonb; v_previous uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into c from public.lx_cases where id=p_case for update;
 if not found then raise exception 'Case not found' using errcode='P0002'; end if;
 if not (c.assigned_lawyer_id=auth.uid() and exists(select 1 from public.lx_memberships where user_id=auth.uid() and organization_id=c.legal_firm_id and active and role='reviewer')) then
  raise exception 'Not authorized to issue a legal clearance decision' using errcode='42501'; end if;
 select * into r from public.lx_reports where id=p_report and case_id=p_case and status='approved';
 if not found then raise exception 'An approved report for this case is required' using errcode='23514'; end if;
 if p_outcome not in ('cleared','cleared_with_conditions','not_cleared') then raise exception 'Invalid decision outcome' using errcode='22023'; end if;
 if p_outcome='cleared_with_conditions' and (jsonb_typeof(p_conditions)<>'array' or jsonb_array_length(p_conditions)=0 or exists(select 1 from jsonb_array_elements(p_conditions) x where nullif(x->>'id','') is null or nullif(x->>'text','') is null)) then raise exception 'Conditional clearance requires identified, described conditions' using errcode='23514'; end if;
 if p_outcome='cleared' and c.status='cleared_with_conditions' then
  select id,conditions into v_previous,v_conditions from public.lx_clearance_decisions where case_id=p_case and outcome='cleared_with_conditions' order by approved_at desc limit 1;
  if v_conditions is null then raise exception 'Conditional decision record missing' using errcode='23514'; end if;
  if exists(select 1 from jsonb_array_elements(v_conditions) x where not exists(select 1 from public.lx_condition_reviews cr where cr.conditional_decision_id=v_previous and cr.condition_key=x->>'id' and cr.accepted and cardinality(cr.evidence_document_ids)>0 and cr.reviewed_by=c.assigned_lawyer_id)) then
   raise exception 'Every condition requires linked evidence and an explicit authorized review' using errcode='23514'; end if;
 end if;
 perform set_config('lextrack.clearance_rpc','on',true);
 insert into public.lx_clearance_decisions(case_id,outcome,conditions,conditions_satisfied_at,approving_lawyer,report_id,supersedes,decision_note)
 values(p_case,p_outcome,coalesce(p_conditions,'[]'::jsonb),case when p_outcome='cleared' and c.status='cleared_with_conditions' then now() end,auth.uid(),p_report,(select id from public.lx_clearance_decisions where case_id=p_case order by approved_at desc limit 1),p_note)
 returning id into decision_id;
 update public.lx_cases set status=p_outcome,report_version=r.version where id=p_case;
 insert into public.lx_case_events(case_id,actor_id,action,from_status,to_status,metadata) values(p_case,auth.uid(),'Clearance decision issued',c.status,p_outcome,jsonb_build_object('decision_id',decision_id,'report_id',p_report,'report_version',r.version,'conditions',p_conditions));
 return decision_id;
end; $$;
revoke all on function public.lx_record_clearance_decision(uuid,text,uuid,text,jsonb) from public,anon;
grant execute on function public.lx_record_clearance_decision(uuid,text,uuid,text,jsonb) to authenticated;
revoke all on function public.lx_review_condition(uuid,text,uuid[],boolean) from public,anon;
grant execute on function public.lx_review_condition(uuid,text,uuid[],boolean) to authenticated;

alter table public.lx_profiles enable row level security;
alter table public.lx_organizations enable row level security;
alter table public.lx_memberships enable row level security;
alter table public.lx_firms enable row level security;
alter table public.lx_firm_state_assignments enable row level security;
alter table public.lx_cases enable row level security;
alter table public.lx_case_events enable row level security;
alter table public.lx_documents enable row level security;
alter table public.lx_reports enable row level security;
alter table public.lx_clearance_decisions enable row level security;
alter table public.lx_condition_reviews enable row level security;

create policy lx_profile_self_or_admin on public.lx_profiles for select to authenticated using (id=auth.uid() or public.lx_is_company_admin());
create policy lx_profile_self_update on public.lx_profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid());
create policy lx_org_members_read on public.lx_organizations for select to authenticated using (public.lx_is_company_admin() or public.lx_is_org_member(id));
create policy lx_membership_scoped_read on public.lx_memberships for select to authenticated using (user_id=auth.uid() or public.lx_is_company_admin() or public.lx_can_administer_org(organization_id));
create policy lx_firms_read on public.lx_firms for select to authenticated using (public.lx_is_company_admin() or public.lx_is_org_member(organization_id) or application_status='approved');
create policy lx_assignments_read on public.lx_firm_state_assignments for select to authenticated using (true);
create policy lx_cases_read on public.lx_cases for select to authenticated using (public.lx_can_access_case(id));
create policy lx_case_events_read on public.lx_case_events for select to authenticated using (public.lx_can_access_case(case_id));
create policy lx_documents_read on public.lx_documents for select to authenticated using (case_id is not null and public.lx_can_access_case(case_id));
create policy lx_documents_insert on public.lx_documents for insert to authenticated with check (uploaded_by=auth.uid() and case_id is not null and public.lx_can_access_case(case_id));
create policy lx_reports_read on public.lx_reports for select to authenticated using (public.lx_can_access_case(case_id));
create policy lx_reports_insert on public.lx_reports for insert to authenticated with check (authored_by=auth.uid() and public.lx_can_access_case(case_id));
create policy lx_clearance_read on public.lx_clearance_decisions for select to authenticated using (public.lx_can_access_case(case_id));
create policy lx_condition_reviews_read on public.lx_condition_reviews for select to authenticated using (exists(select 1 from public.lx_clearance_decisions d where d.id=conditional_decision_id and public.lx_can_access_case(d.case_id)));
-- Deny direct client inserts/updates/deletes to audit and decision records. Service function owns decisions.
revoke all on public.lx_profiles,public.lx_organizations,public.lx_memberships,public.lx_firms,public.lx_firm_state_assignments,public.lx_cases,public.lx_case_events,public.lx_documents,public.lx_reports,public.lx_clearance_decisions,public.lx_condition_reviews from public,anon,authenticated;
grant all on public.lx_profiles,public.lx_organizations,public.lx_memberships,public.lx_firms,public.lx_firm_state_assignments,public.lx_cases,public.lx_case_events,public.lx_documents,public.lx_reports,public.lx_clearance_decisions,public.lx_condition_reviews to service_role;
grant select on public.lx_profiles,public.lx_organizations,public.lx_memberships,public.lx_firms,public.lx_firm_state_assignments,public.lx_cases,public.lx_case_events,public.lx_documents,public.lx_reports,public.lx_clearance_decisions,public.lx_condition_reviews to authenticated;
grant update on public.lx_profiles to authenticated;
grant insert on public.lx_documents,public.lx_reports to authenticated;

-- <<< LEXTRACK source migration 001_lextrack_core.sql

-- >>> LEXTRACK source migration 002_platform_auth_support_storage.sql
-- LEXTRACK-only backend extension. Apply after 001_lextrack_core.sql.
-- The browser receives only the project's public anon/publishable key. Never expose service_role.

alter table public.lx_profiles
  add column if not exists account_type text not null default 'buyer'
    check (account_type in ('buyer','seller','firm_admin','lawyer','reviewer')),
  add column if not exists account_status text not null default 'active'
    check (account_status in ('active','suspended')),
  add column if not exists updated_at timestamptz not null default now();

do $$ begin
  alter table public.lx_cases add constraint lx_cases_seller_user_fk
    foreign key (seller_user_id) references auth.users(id) on delete set null;
exception when duplicate_object then null; end $$;
alter table public.lx_cases add column if not exists property_record_id uuid;
alter table public.lx_cases add column if not exists legal_request_id uuid;

create or replace function public.lx_current_user_active() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from public.lx_profiles p where p.id=auth.uid() and p.account_status='active');
$$;
revoke all on function public.lx_current_user_active() from public,anon;
grant execute on function public.lx_current_user_active() to authenticated;

create table public.lx_platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin','support_admin','legal_operations','finance')),
  active boolean not null default true,
  invited_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  check (role <> 'super_admin' or user_id is not null)
);
alter table public.lx_platform_admins enable row level security;
revoke all on public.lx_platform_admins from public, anon, authenticated;
grant select on public.lx_platform_admins to authenticated;
create policy lx_platform_admins_self_or_super_read on public.lx_platform_admins
  for select to authenticated using (user_id=auth.uid() or public.lx_is_company_admin());

create or replace function public.lx_is_super_admin() returns boolean
language sql stable security definer set search_path=public,auth,pg_temp as $$
  select exists(select 1 from auth.users u join public.lx_platform_admins a on a.user_id=u.id
    where u.id=auth.uid() and lower(u.email)='adminlextrack2007@gmail.com' and u.email_confirmed_at is not null
      and a.active and a.role='super_admin'
      and exists(select 1 from public.lx_profiles p where p.id=u.id and p.account_status='active'));
$$;
create or replace function public.lx_is_platform_admin() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select public.lx_current_user_active() and (public.lx_is_super_admin() or exists(
    select 1 from public.lx_platform_admins a where a.user_id=auth.uid() and a.active
      and a.role in ('support_admin','legal_operations','finance')
      and lower(auth.jwt()->>'email')<>'adminlextrack2007@gmail.com'
  ));
$$;
create or replace function public.lx_has_platform_role(p_roles text[]) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select public.lx_current_user_active() and (public.lx_is_super_admin() or exists(
    select 1 from public.lx_platform_admins a where a.user_id=auth.uid() and a.active and a.role=any(p_roles)
      and (a.role<>'super_admin' or exists(select 1 from auth.users u where u.id=auth.uid() and lower(u.email)='adminlextrack2007@gmail.com' and u.email_confirmed_at is not null))
  ));
$$;
create or replace function public.lx_is_company_admin() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select public.lx_is_super_admin();
$$;
revoke all on function public.lx_is_super_admin() from public,anon;
revoke all on function public.lx_is_platform_admin() from public,anon;
revoke all on function public.lx_has_platform_role(text[]) from public,anon;
grant execute on function public.lx_is_super_admin() to authenticated;
grant execute on function public.lx_is_platform_admin() to authenticated;
grant execute on function public.lx_has_platform_role(text[]) to authenticated;
create or replace function public.lx_is_org_member(target_org uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select public.lx_current_user_active() and exists(select 1 from public.lx_memberships m where m.organization_id=target_org and m.user_id=auth.uid() and m.active);
$$;
create or replace function public.lx_can_administer_org(target_org uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select public.lx_current_user_active() and exists(select 1 from public.lx_memberships m where m.organization_id=target_org and m.user_id=auth.uid() and m.active and m.role in ('firm_admin','reviewer'));
$$;

create or replace function public.lx_provision_super_admin()
returns uuid language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare target_id uuid;
begin
  if auth.uid() is not null then raise exception 'Run provisioning only from the trusted Supabase SQL editor' using errcode='42501'; end if;
  select id into target_id from auth.users
    where lower(email)='adminlextrack2007@gmail.com' and email_confirmed_at is not null;
  if target_id is null then raise exception 'The designated admin account must first complete verified email sign-up' using errcode='P0002'; end if;
  if exists(select 1 from public.lx_platform_admins where role='super_admin' and user_id<>target_id) then
    raise exception 'A different Super Admin already exists; manual security review is required' using errcode='23505';
  end if;
  insert into public.lx_platform_admins(user_id,role,active)
    values(target_id,'super_admin',true)
    on conflict(user_id) do update set role='super_admin',active=true;
  return target_id;
end; $$;
revoke all on function public.lx_provision_super_admin() from public,anon,authenticated;
grant execute on function public.lx_provision_super_admin() to service_role;

create or replace function public.lx_handle_new_user() returns trigger
language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare requested_type text;
begin
  requested_type := case when new.raw_user_meta_data->>'account_type'='seller' then 'seller' else 'buyer' end;
  insert into public.lx_profiles(id,display_name,account_type)
    values(new.id,coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'),''),split_part(new.email,'@',1)),requested_type)
    on conflict(id) do nothing;
  return new;
end; $$;
drop trigger if exists lx_auth_user_created on auth.users;
create trigger lx_auth_user_created after insert on auth.users
  for each row execute function public.lx_handle_new_user();
revoke update on public.lx_profiles from authenticated;
grant update(display_name) on public.lx_profiles to authenticated;
create policy lx_profile_admin_read on public.lx_profiles for select to authenticated
  using (public.lx_is_platform_admin());
create policy lx_profile_admin_update on public.lx_profiles for update to authenticated
  using (public.lx_is_super_admin()) with check (public.lx_is_super_admin());

create table public.lx_properties (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id),
  state_code text not null references public.lx_firm_state_assignments(state_code),
  address text not null,
  title_reference text,
  property_type text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.lx_legal_requests (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null unique references public.lx_cases(id) on delete cascade,
  requested_by uuid not null references auth.users(id),
  transaction_type text not null check (transaction_type in ('purchase','rental')),
  request_status text not null default 'submitted' check (request_status in ('submitted','assigned','in_progress','completed','cancelled','not_required')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.lx_lawyers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid not null references public.lx_firms(organization_id) on delete cascade,
  bar_number text,
  professional_details jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','active','suspended','removed')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.lx_disputes (
  id uuid primary key default gen_random_uuid(), case_id uuid not null references public.lx_cases(id) on delete cascade,
  opened_by uuid not null references auth.users(id), reason text not null, status text not null default 'open' check(status in ('open','under_review','resolved','dismissed')),
  resolution text, resolved_by uuid references auth.users(id), created_at timestamptz not null default now(), resolved_at timestamptz
);
create table public.lx_payments (
  id uuid primary key default gen_random_uuid(), case_id uuid not null references public.lx_cases(id),
  payer_id uuid not null references auth.users(id), amount numeric(14,2) not null check(amount>0), currency text not null default 'NGN',
  status text not null default 'pending' check(status in ('pending','succeeded','failed','refunded')),
  provider text, provider_reference text unique, verified_at timestamptz, created_at timestamptz not null default now()
);
create table public.lx_firm_payment_records (
  id uuid primary key default gen_random_uuid(), case_id uuid not null references public.lx_cases(id),
  organization_id uuid not null references public.lx_firms(organization_id), amount numeric(14,2) not null check(amount>=0),
  currency text not null default 'NGN', status text not null default 'pending' check(status in ('pending','paid','failed','cancelled')),
  payment_reference text, paid_at timestamptz, created_at timestamptz not null default now()
);
create table public.lx_support_conversations (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  assigned_admin_id uuid references public.lx_platform_admins(user_id), subject text not null check(length(trim(subject)) between 3 and 160),
  category text not null, status text not null default 'open' check(status in ('open','pending','resolved','closed')),
  priority text not null default 'normal' check(priority in ('low','normal','high','urgent')),
  unread_for_user integer not null default 0 check(unread_for_user>=0), unread_for_admin integer not null default 0 check(unread_for_admin>=0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), last_message_at timestamptz not null default now()
);
create index lx_support_user_updated_idx on public.lx_support_conversations(user_id,last_message_at desc);
create table public.lx_support_messages (
  id uuid primary key default gen_random_uuid(), conversation_id uuid not null references public.lx_support_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id), sender_role text not null check(sender_role in ('user','support_admin','super_admin')),
  content text not null check(length(trim(content)) between 1 and 10000), read_at timestamptz,
  message_type text not null default 'message' check(message_type in ('message','system')), created_at timestamptz not null default now()
);
create index lx_support_messages_conv_idx on public.lx_support_messages(conversation_id,created_at);
create table public.lx_support_internal_notes (
  id uuid primary key default gen_random_uuid(), conversation_id uuid not null references public.lx_support_conversations(id) on delete cascade,
  administrator_id uuid not null references public.lx_platform_admins(user_id), content text not null check(length(trim(content)) between 1 and 10000), created_at timestamptz not null default now()
);
create table public.lx_notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null, title text not null, body text not null, entity_type text, entity_id uuid,
  read_at timestamptz, created_at timestamptz not null default now()
);
create index lx_notifications_user_idx on public.lx_notifications(user_id,created_at desc);
create table public.lx_audit_logs (
  id bigint generated always as identity primary key, actor_id uuid references auth.users(id), action text not null,
  entity_type text not null, entity_id text not null, reason text, details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index lx_audit_entity_idx on public.lx_audit_logs(entity_type,entity_id,created_at desc);
create table public.lx_admin_invitations (
  id uuid primary key default gen_random_uuid(), email text not null, role text not null check(role in ('support_admin','legal_operations','finance')),
  token_hash text not null unique, invited_by uuid not null references public.lx_platform_admins(user_id), expires_at timestamptz not null,
  accepted_by uuid references auth.users(id), accepted_at timestamptz, created_at timestamptz not null default now()
);

create or replace function public.lx_can_access_case(p_case uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select public.lx_current_user_active() and exists(select 1 from public.lx_cases c where c.id=p_case and (
    public.lx_is_platform_admin() or c.buyer_user_id=auth.uid() or c.seller_user_id=auth.uid() or c.assigned_lawyer_id=auth.uid()
    or exists(select 1 from public.lx_memberships m where m.organization_id=c.legal_firm_id and m.user_id=auth.uid() and m.active and m.role in ('firm_admin','lawyer','reviewer'))
  ));
$$;
revoke all on function public.lx_can_access_case(uuid) from public,anon;
grant execute on function public.lx_can_access_case(uuid) to authenticated;

create or replace function public.lx_create_legal_request(
  p_case_number text,p_transaction_id text,p_property_id text,p_state_code text,p_address text,
  p_transaction_type text,p_requested_service text,p_party_details jsonb default '{}'::jsonb,p_deadline date default null
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare case_id uuid; selected_firm uuid; next_status text;
begin
  if auth.uid() is null then raise exception 'Sign in is required' using errcode='28000'; end if;
  if not exists(select 1 from public.lx_profiles p where p.id=auth.uid() and p.account_status='active' and p.account_type='buyer') then raise exception 'An active buyer account is required to create a purchase request' using errcode='42501'; end if;
  if p_transaction_type not in ('purchase','rental') then raise exception 'Unsupported transaction type' using errcode='22023'; end if;
  if p_transaction_type='purchase' and p_requested_service='rental' then raise exception 'Purchase verification requires a purchase service' using errcode='23514'; end if;
  select a.organization_id into selected_firm from public.lx_firm_state_assignments a
    join public.lx_firms f on f.organization_id=a.organization_id
    where a.state_code=p_state_code and f.application_status='approved';
  if p_transaction_type='purchase' and selected_firm is null then raise exception 'No approved firm is assigned to this state' using errcode='23514'; end if;
  next_status := case when p_transaction_type='rental' then 'not_required' else 'awaiting_firm_acceptance' end;
  insert into public.lx_cases(case_number,marketplace_transaction_id,marketplace_property_id,property_state_code,property_snapshot,buyer_user_id,legal_firm_id,requested_service,status,deadline)
  values(p_case_number,p_transaction_id,p_property_id,p_state_code,jsonb_build_object('address',p_address,'transaction_type',p_transaction_type,'buyer_name',(select display_name from public.lx_profiles where id=auth.uid()),'seller_name',nullif(trim(p_party_details->>'seller_name'),''),'party_data_source','requester_entered'),auth.uid(),selected_firm,p_requested_service,next_status,p_deadline)
  returning id into case_id;
  insert into public.lx_legal_requests(case_id,requested_by,transaction_type,request_status)
    values(case_id,auth.uid(),p_transaction_type,case when p_transaction_type='rental' then 'not_required' else 'assigned' end);
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details)
    values(auth.uid(),'Create legal request','case',case_id::text,jsonb_build_object('transaction_type',p_transaction_type,'state_code',p_state_code));
  return case_id;
end; $$;
revoke all on function public.lx_create_legal_request(text,text,text,text,text,text,text,jsonb,date) from public,anon;
grant execute on function public.lx_create_legal_request(text,text,text,text,text,text,text,jsonb,date) to authenticated;

create or replace function public.lx_transition_case(p_case uuid,p_next_status text,p_note text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.lx_cases;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if length(trim(coalesce(p_note,'')))<3 then raise exception 'A status change reason is required' using errcode='23514'; end if;
  select * into c from public.lx_cases where id=p_case for update;
  if not found then raise exception 'Case not found' using errcode='P0002'; end if;
  if p_next_status in ('cleared','cleared_with_conditions','not_cleared') then raise exception 'Final clearance outcomes require the reviewed report decision workflow' using errcode='42501'; end if;
  if not public.lx_valid_transition(c.status,p_next_status) then raise exception 'Invalid legal case transition' using errcode='23514'; end if;
  if not public.lx_is_super_admin() and not (
    (c.buyer_user_id=auth.uid() and p_next_status='cancelled' and c.status in ('requested','awaiting_firm_acceptance'))
    or (c.assigned_lawyer_id=auth.uid() and exists(select 1 from public.lx_memberships m where m.organization_id=c.legal_firm_id and m.user_id=auth.uid() and m.active and m.role in ('firm_admin','lawyer','reviewer')))
    or exists(select 1 from public.lx_memberships m where m.organization_id=c.legal_firm_id and m.user_id=auth.uid() and m.active and m.role='firm_admin' and p_next_status in ('accepted','cancelled'))
  ) then raise exception 'Not authorized to update this case' using errcode='42501'; end if;
  update public.lx_cases set status=p_next_status where id=p_case;
  insert into public.lx_case_events(case_id,actor_id,action,from_status,to_status,metadata)
    values(p_case,auth.uid(),trim(p_note),c.status,p_next_status,jsonb_build_object('reason',trim(p_note)));
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,reason)
    values(auth.uid(),'Transition legal case','case',p_case::text,trim(p_note));
end; $$;
revoke all on function public.lx_transition_case(uuid,text,text) from public,anon;
grant execute on function public.lx_transition_case(uuid,text,text) to authenticated;

create or replace function public.lx_submit_firm_application(p_name text,p_email text,p_phone text,p_registration jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare org_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in is required' using errcode='28000'; end if;
  if length(trim(p_name))<3 then raise exception 'Enter the registered firm name' using errcode='23514'; end if;
  insert into public.lx_organizations(name,kind,status) values(trim(p_name),'legal_firm','pending') returning id into org_id;
  insert into public.lx_memberships(organization_id,user_id,role) values(org_id,auth.uid(),'firm_admin');
  insert into public.lx_firms(organization_id,legal_name,registration_data,application_status,contact_email,contact_phone)
    values(org_id,trim(p_name),coalesce(p_registration,'{}'::jsonb),'submitted',lower(trim(p_email)),nullif(trim(p_phone),''));
  update public.lx_profiles set account_type='firm_admin',updated_at=now() where id=auth.uid();
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id) values(auth.uid(),'Submit law firm application','law_firm',org_id::text);
  return org_id;
end; $$;
revoke all on function public.lx_submit_firm_application(text,text,text,jsonb) from public,anon;
grant execute on function public.lx_submit_firm_application(text,text,text,jsonb) to authenticated;

create or replace function public.lx_admin_set_firm_status(p_organization uuid,p_status text,p_reason text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.lx_is_super_admin() then raise exception 'Super Admin authorization required' using errcode='42501'; end if;
  if p_status not in ('approved','rejected','suspended','under_review','information_requested') then raise exception 'Invalid firm status' using errcode='22023'; end if;
  update public.lx_firms set application_status=p_status,updated_at=now() where organization_id=p_organization;
  if not found then raise exception 'Law firm not found' using errcode='P0002'; end if;
  update public.lx_organizations set status=case when p_status='approved' then 'approved' when p_status='suspended' then 'suspended' when p_status='rejected' then 'rejected' else 'pending' end where id=p_organization;
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,reason) values(auth.uid(),'Set law firm status','law_firm',p_organization::text,p_reason);
end; $$;
revoke all on function public.lx_admin_set_firm_status(uuid,text,text) from public,anon;
grant execute on function public.lx_admin_set_firm_status(uuid,text,text) to authenticated;

create or replace function public.lx_admin_assign_firm(p_state_code text,p_organization uuid,p_reason text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.lx_is_super_admin() then raise exception 'Super Admin authorization required' using errcode='42501'; end if;
  if p_organization is not null and not exists(select 1 from public.lx_firms where organization_id=p_organization and application_status='approved') then
    raise exception 'Only an approved law firm may be assigned' using errcode='23514';
  end if;
  update public.lx_firm_state_assignments set organization_id=p_organization,assigned_at=case when p_organization is null then null else now() end,assigned_by=auth.uid()
    where state_code=p_state_code;
  if not found then raise exception 'Unknown Nigerian state code' using errcode='P0002'; end if;
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,reason) values(auth.uid(),'Assign law firm to state','state_assignment',p_state_code,p_reason);
end; $$;
revoke all on function public.lx_admin_assign_firm(text,uuid,text) from public,anon;
grant execute on function public.lx_admin_assign_firm(text,uuid,text) to authenticated;

create or replace function public.lx_admin_set_account_status(p_user uuid,p_status text,p_reason text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.lx_is_super_admin() then raise exception 'Super Admin authorization required' using errcode='42501'; end if;
  if p_user=auth.uid() or p_status not in ('active','suspended') or length(trim(coalesce(p_reason,'')))<3 then raise exception 'Invalid account status change' using errcode='23514'; end if;
  update public.lx_profiles set account_status=p_status,updated_at=now() where id=p_user;
  if not found then raise exception 'Profile not found' using errcode='P0002'; end if;
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,reason) values(auth.uid(),case when p_status='suspended' then 'Suspend account' else 'Reactivate account' end,'profile',p_user::text,p_reason);
end; $$;
revoke all on function public.lx_admin_set_account_status(uuid,text,text) from public,anon;
grant execute on function public.lx_admin_set_account_status(uuid,text,text) to authenticated;

create or replace function public.lx_admin_list_users()
returns table(user_id uuid,display_name text,email text,account_type text,account_status text,created_at timestamptz)
language plpgsql security definer set search_path=public,auth,pg_temp as $$
begin
  if not public.lx_is_super_admin() then raise exception 'Super Admin authorization required' using errcode='42501'; end if;
  return query select p.id,p.display_name,u.email,p.account_type,p.account_status,u.created_at
    from public.lx_profiles p join auth.users u on u.id=p.id order by u.created_at desc;
end; $$;
revoke all on function public.lx_admin_list_users() from public,anon;
grant execute on function public.lx_admin_list_users() to authenticated;

create or replace function public.lx_admin_list_firms()
returns table(organization_id uuid,legal_name text,application_status text,approval_expires_at date,contact_email text,contact_phone text,created_at timestamptz,state_codes text[])
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.lx_is_super_admin() then raise exception 'Super Admin authorization required' using errcode='42501'; end if;
  return query select f.organization_id,f.legal_name,f.application_status,f.approval_expires_at,f.contact_email,f.contact_phone,f.created_at,
    coalesce(array_agg(a.state_code) filter(where a.state_code is not null),array[]::text[])
    from public.lx_firms f left join public.lx_firm_state_assignments a on a.organization_id=f.organization_id
    group by f.organization_id order by f.created_at desc;
end; $$;
revoke all on function public.lx_admin_list_firms() from public,anon;
grant execute on function public.lx_admin_list_firms() to authenticated;

create or replace function public.lx_admin_list_lawyers()
returns table(user_id uuid,display_name text,email text,organization_id uuid,firm_name text,bar_number text,status text,created_at timestamptz)
language plpgsql security definer set search_path=public,auth,pg_temp as $$
begin
  if not public.lx_is_super_admin() then raise exception 'Super Admin authorization required' using errcode='42501'; end if;
  return query select l.user_id,p.display_name,u.email,l.organization_id,f.legal_name,l.bar_number,l.status,l.created_at
    from public.lx_lawyers l join public.lx_profiles p on p.id=l.user_id join auth.users u on u.id=l.user_id
      join public.lx_firms f on f.organization_id=l.organization_id order by p.display_name;
end; $$;
revoke all on function public.lx_admin_list_lawyers() from public,anon;
grant execute on function public.lx_admin_list_lawyers() to authenticated;

create or replace function public.lx_admin_audit_page(p_limit integer default 250)
returns setof public.lx_audit_logs language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.lx_is_super_admin() then raise exception 'Super Admin authorization required' using errcode='42501'; end if;
  return query select * from public.lx_audit_logs order by created_at desc limit greatest(1,least(coalesce(p_limit,250),1000));
end; $$;
revoke all on function public.lx_admin_audit_page(integer) from public,anon;
grant execute on function public.lx_admin_audit_page(integer) to authenticated;

create or replace function public.lx_support_message_guard() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare owner_id uuid;
begin
  select user_id into owner_id from public.lx_support_conversations where id=new.conversation_id for update;
  if owner_id is null then raise exception 'Conversation not found' using errcode='P0002'; end if;
  if new.sender_id<>auth.uid() then raise exception 'Sender must be the authenticated account' using errcode='42501'; end if;
  if owner_id=auth.uid() then new.sender_role='user';
  elsif public.lx_has_platform_role(array['support_admin']) then new.sender_role=case when public.lx_is_super_admin() then 'super_admin' else 'support_admin' end;
  else raise exception 'Not authorized to reply to this conversation' using errcode='42501'; end if;
  new.created_at=now();
  update public.lx_support_conversations set updated_at=now(),last_message_at=new.created_at,
    unread_for_admin=case when new.sender_role='user' then unread_for_admin+1 else unread_for_admin end,
    unread_for_user=case when new.sender_role<>'user' then unread_for_user+1 else unread_for_user end,
    status=case when new.sender_role<>'user' and status='resolved' then 'open' else status end
    where id=new.conversation_id;
  return new;
end; $$;
create trigger lx_support_message_guard before insert on public.lx_support_messages for each row execute function public.lx_support_message_guard();

create or replace function public.lx_create_support_conversation(p_subject text,p_category text,p_message text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare conversation_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in is required' using errcode='28000'; end if;
  if length(trim(coalesce(p_message,'')))<1 then raise exception 'A first message is required' using errcode='23514'; end if;
  insert into public.lx_support_conversations(user_id,subject,category) values(auth.uid(),trim(p_subject),trim(p_category)) returning id into conversation_id;
  insert into public.lx_support_messages(conversation_id,sender_id,sender_role,content) values(conversation_id,auth.uid(),'user',trim(p_message));
  return conversation_id;
end; $$;
revoke all on function public.lx_create_support_conversation(text,text,text) from public,anon;
grant execute on function public.lx_create_support_conversation(text,text,text) to authenticated;

create or replace function public.lx_user_set_support_status(p_conversation uuid,p_status text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if p_status not in ('open','closed') then raise exception 'Users may only close or reopen their own conversations' using errcode='42501'; end if;
  update public.lx_support_conversations set status=p_status,updated_at=now()
    where id=p_conversation and user_id=auth.uid();
  if not found then raise exception 'Conversation not found or not owned by this account' using errcode='P0002'; end if;
end; $$;
revoke all on function public.lx_user_set_support_status(uuid,text) from public,anon;
grant execute on function public.lx_user_set_support_status(uuid,text) to authenticated;

create or replace function public.lx_mark_support_read(p_conversation uuid,p_side text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare owner_id uuid;
begin
  select user_id into owner_id from public.lx_support_conversations where id=p_conversation;
  if owner_id is null then raise exception 'Conversation not found' using errcode='P0002'; end if;
  if p_side='user' and owner_id=auth.uid() then
    update public.lx_support_conversations set unread_for_user=0 where id=p_conversation;
    update public.lx_support_messages set read_at=now() where conversation_id=p_conversation and sender_role<>'user' and read_at is null;
  elsif p_side='admin' and public.lx_has_platform_role(array['support_admin']) then
    update public.lx_support_conversations set unread_for_admin=0 where id=p_conversation;
    update public.lx_support_messages set read_at=now() where conversation_id=p_conversation and sender_role='user' and read_at is null;
  else raise exception 'Not authorized to mark these messages as read' using errcode='42501'; end if;
end; $$;
revoke all on function public.lx_mark_support_read(uuid,text) from public,anon;
grant execute on function public.lx_mark_support_read(uuid,text) to authenticated;

create or replace function public.lx_admin_set_support_status(p_conversation uuid,p_status text,p_priority text default null,p_assignee uuid default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.lx_has_platform_role(array['support_admin']) then raise exception 'Support administrator authorization required' using errcode='42501'; end if;
  if p_status not in ('open','pending','resolved','closed') or (p_priority is not null and p_priority not in ('low','normal','high','urgent')) then raise exception 'Invalid support state' using errcode='22023'; end if;
  if p_assignee is not null and not exists(select 1 from public.lx_platform_admins where user_id=p_assignee and active and role in ('support_admin','super_admin')) then raise exception 'Invalid support assignee' using errcode='23514'; end if;
  update public.lx_support_conversations set status=p_status,priority=coalesce(p_priority,priority),assigned_admin_id=p_assignee,updated_at=now() where id=p_conversation;
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id) values(auth.uid(),'Update support conversation','support_conversation',p_conversation::text);
end; $$;
revoke all on function public.lx_admin_set_support_status(uuid,text,text,uuid) from public,anon;
grant execute on function public.lx_admin_set_support_status(uuid,text,text,uuid) to authenticated;

alter table public.lx_properties enable row level security;
alter table public.lx_legal_requests enable row level security;
alter table public.lx_lawyers enable row level security;
alter table public.lx_disputes enable row level security;
alter table public.lx_payments enable row level security;
alter table public.lx_firm_payment_records enable row level security;
alter table public.lx_support_conversations enable row level security;
alter table public.lx_support_messages enable row level security;
alter table public.lx_support_internal_notes enable row level security;
alter table public.lx_notifications enable row level security;
alter table public.lx_audit_logs enable row level security;
alter table public.lx_admin_invitations enable row level security;

revoke all on public.lx_properties,public.lx_legal_requests,public.lx_lawyers,public.lx_disputes,public.lx_payments,public.lx_firm_payment_records,public.lx_support_conversations,public.lx_support_messages,public.lx_support_internal_notes,public.lx_notifications,public.lx_audit_logs,public.lx_admin_invitations from public,anon,authenticated;
grant select on public.lx_properties,public.lx_legal_requests,public.lx_lawyers,public.lx_disputes,public.lx_payments,public.lx_firm_payment_records,public.lx_support_conversations,public.lx_support_messages,public.lx_notifications,public.lx_audit_logs to authenticated;
grant insert on public.lx_support_messages,public.lx_support_internal_notes to authenticated;
grant update(read_at) on public.lx_support_messages,public.lx_notifications to authenticated;

create policy lx_properties_scoped_read on public.lx_properties for select to authenticated using (created_by=auth.uid() or public.lx_is_platform_admin());
create policy lx_legal_requests_scoped_read on public.lx_legal_requests for select to authenticated using (requested_by=auth.uid() or public.lx_is_platform_admin() or public.lx_can_access_case(case_id));
create policy lx_lawyers_scoped_read on public.lx_lawyers for select to authenticated using (user_id=auth.uid() or public.lx_is_platform_admin() or public.lx_is_org_member(organization_id));
create policy lx_disputes_scoped_read on public.lx_disputes for select to authenticated using (public.lx_can_access_case(case_id));
create policy lx_disputes_admin_read on public.lx_disputes for select to authenticated using (public.lx_is_platform_admin());
create policy lx_payments_scoped_read on public.lx_payments for select to authenticated using (payer_id=auth.uid() or public.lx_is_platform_admin());
create policy lx_firm_payments_admin_read on public.lx_firm_payment_records for select to authenticated using (public.lx_is_platform_admin() or public.lx_is_org_member(organization_id));
create policy lx_support_owner_or_staff_read on public.lx_support_conversations for select to authenticated using (user_id=auth.uid() or public.lx_has_platform_role(array['support_admin']));
create policy lx_support_owner_create on public.lx_support_conversations for insert to authenticated with check (user_id=auth.uid());
create policy lx_support_messages_owner_or_staff_read on public.lx_support_messages for select to authenticated
  using (exists(select 1 from public.lx_support_conversations c where c.id=conversation_id and (c.user_id=auth.uid() or public.lx_has_platform_role(array['support_admin']))));
create policy lx_support_message_sender_insert on public.lx_support_messages for insert to authenticated
  with check (sender_id=auth.uid() and exists(select 1 from public.lx_support_conversations c where c.id=conversation_id and (c.user_id=auth.uid() or public.lx_has_platform_role(array['support_admin']))));
create policy lx_support_notes_staff_read on public.lx_support_internal_notes for select to authenticated using (public.lx_has_platform_role(array['support_admin']));
create policy lx_support_notes_staff_insert on public.lx_support_internal_notes for insert to authenticated
  with check (administrator_id=auth.uid() and public.lx_has_platform_role(array['support_admin']));
create policy lx_notifications_self_read on public.lx_notifications for select to authenticated using (user_id=auth.uid() or public.lx_is_platform_admin());
create policy lx_notifications_self_update on public.lx_notifications for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy lx_audit_super_read on public.lx_audit_logs for select to authenticated using (public.lx_is_super_admin());
create policy lx_invitation_super_read on public.lx_admin_invitations for select to authenticated using (public.lx_is_super_admin());

-- Private legal-document bucket. Object paths are <case uuid>/<uploader uuid>/<filename>.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('lextrack-private','lextrack-private',false,26214400,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=26214400,allowed_mime_types=excluded.allowed_mime_types;
create policy lx_private_docs_read on storage.objects for select to authenticated
  using (bucket_id='lextrack-private' and (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$' and public.lx_can_access_case(((storage.foldername(name))[1])::uuid));
create policy lx_private_docs_insert on storage.objects for insert to authenticated
  with check (bucket_id='lextrack-private' and (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
    and (storage.foldername(name))[2]=auth.uid()::text and public.lx_can_access_case(((storage.foldername(name))[1])::uuid));
create policy lx_private_docs_delete on storage.objects for delete to authenticated
  using (bucket_id='lextrack-private' and owner_id=auth.uid()::text and public.lx_can_access_case(((storage.foldername(name))[1])::uuid));

do $$ begin
  alter publication supabase_realtime add table public.lx_support_conversations;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.lx_support_messages;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.lx_notifications;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- <<< LEXTRACK source migration 002_platform_auth_support_storage.sql

-- >>> LEXTRACK source migration 003_admin_workflows_notifications.sql
-- Admin-managed lawyer records, notifications, and audit events for LEXTRACK.

create table public.lx_lawyer_assignment_history (
  id bigint generated always as identity primary key,
  lawyer_user_id uuid not null references auth.users(id),
  previous_organization_id uuid references public.lx_firms(organization_id),
  new_organization_id uuid references public.lx_firms(organization_id),
  changed_by uuid not null references auth.users(id),
  reason text not null,
  created_at timestamptz not null default now()
);
alter table public.lx_lawyer_assignment_history enable row level security;
revoke all on public.lx_lawyer_assignment_history from public,anon,authenticated;
grant select on public.lx_lawyer_assignment_history to authenticated;
create policy lx_lawyer_assignment_history_super_read on public.lx_lawyer_assignment_history
  for select to authenticated using (public.lx_is_super_admin());

create or replace function public.lx_admin_add_lawyer(p_user uuid,p_organization uuid,p_bar_number text,p_reason text)
returns void language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare prior_org uuid;
begin
  if not public.lx_is_super_admin() then raise exception 'Super Admin authorization required' using errcode='42501'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'A reason is required' using errcode='23514'; end if;
  if not exists(select 1 from public.lx_profiles where id=p_user and account_status='active' and account_type in ('buyer','seller','lawyer')) then
    raise exception 'Select an active registered user account' using errcode='23514'; end if;
  if not exists(select 1 from public.lx_firms where organization_id=p_organization and application_status='approved') then
    raise exception 'The law firm must be approved' using errcode='23514'; end if;
  select organization_id into prior_org from public.lx_lawyers where user_id=p_user;
  update public.lx_memberships set active=false where user_id=p_user and role='lawyer';
  insert into public.lx_memberships(organization_id,user_id,role,active)
    values(p_organization,p_user,'lawyer',true)
    on conflict(organization_id,user_id) do update set role='lawyer',active=true;
  update public.lx_profiles set account_type='lawyer',updated_at=now() where id=p_user;
  insert into public.lx_lawyers(user_id,organization_id,bar_number,status)
    values(p_user,p_organization,nullif(trim(p_bar_number),''),'active')
    on conflict(user_id) do update set organization_id=excluded.organization_id,bar_number=excluded.bar_number,status='active',updated_at=now();
  insert into public.lx_lawyer_assignment_history(lawyer_user_id,previous_organization_id,new_organization_id,changed_by,reason)
    values(p_user,prior_org,p_organization,auth.uid(),trim(p_reason));
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,reason)
    values(auth.uid(),'Assign lawyer to firm','lawyer',p_user::text,trim(p_reason));
end; $$;
revoke all on function public.lx_admin_add_lawyer(uuid,uuid,text,text) from public,anon;
grant execute on function public.lx_admin_add_lawyer(uuid,uuid,text,text) to authenticated;

create or replace function public.lx_admin_set_lawyer_status(p_user uuid,p_status text,p_reason text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.lx_is_super_admin() then raise exception 'Super Admin authorization required' using errcode='42501'; end if;
  if p_status not in ('active','suspended','removed') or length(trim(coalesce(p_reason,'')))<3 then raise exception 'Invalid lawyer status or missing reason' using errcode='23514'; end if;
  update public.lx_lawyers set status=p_status,updated_at=now() where user_id=p_user;
  if not found then raise exception 'Lawyer record not found' using errcode='P0002'; end if;
  update public.lx_memberships set active=(p_status='active') where user_id=p_user and role='lawyer';
  if p_status='removed' then update public.lx_profiles set account_type='buyer',updated_at=now() where id=p_user; end if;
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,reason)
    values(auth.uid(),'Set lawyer status','lawyer',p_user::text,trim(p_reason));
end; $$;
revoke all on function public.lx_admin_set_lawyer_status(uuid,text,text) from public,anon;
grant execute on function public.lx_admin_set_lawyer_status(uuid,text,text) to authenticated;

create or replace function public.lx_admin_set_support_status(p_conversation uuid,p_status text,p_priority text default null,p_assignee uuid default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.lx_has_platform_role(array['support_admin']) then raise exception 'Support administrator authorization required' using errcode='42501'; end if;
  if p_status not in ('open','pending','resolved','closed') or (p_priority is not null and p_priority not in ('low','normal','high','urgent')) then raise exception 'Invalid support state' using errcode='22023'; end if;
  if p_assignee is not null and not exists(select 1 from public.lx_platform_admins where user_id=p_assignee and active and role in ('support_admin','super_admin')) then raise exception 'Invalid support assignee' using errcode='23514'; end if;
  update public.lx_support_conversations set status=p_status,priority=coalesce(p_priority,priority),assigned_admin_id=coalesce(p_assignee,assigned_admin_id),updated_at=now() where id=p_conversation;
  if not found then raise exception 'Conversation not found' using errcode='P0002'; end if;
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details)
    values(auth.uid(),'Update support conversation','support_conversation',p_conversation::text,jsonb_build_object('status',p_status,'priority',p_priority,'assigned_admin_id',p_assignee));
end; $$;
revoke all on function public.lx_admin_set_support_status(uuid,text,text,uuid) from public,anon;
grant execute on function public.lx_admin_set_support_status(uuid,text,text,uuid) to authenticated;

create or replace function public.lx_audit_support_message() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details)
    values(new.sender_id,case when new.sender_role='user' then 'Send support message' else 'Reply to support conversation' end,'support_conversation',new.conversation_id::text,jsonb_build_object('message_id',new.id));
  if new.sender_role<>'user' then
    insert into public.lx_notifications(user_id,kind,title,body,entity_type,entity_id)
      select c.user_id,'support_reply','Support replied',c.subject,'support_conversation',c.id
      from public.lx_support_conversations c where c.id=new.conversation_id;
  end if;
  return new;
end; $$;
drop trigger if exists lx_support_message_audit on public.lx_support_messages;
create trigger lx_support_message_audit after insert on public.lx_support_messages
  for each row execute function public.lx_audit_support_message();

create or replace function public.lx_audit_support_note() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details)
    values(new.administrator_id,'Add internal support note','support_conversation',new.conversation_id::text,jsonb_build_object('note_id',new.id));
  return new;
end; $$;
drop trigger if exists lx_support_note_audit on public.lx_support_internal_notes;
create trigger lx_support_note_audit after insert on public.lx_support_internal_notes
  for each row execute function public.lx_audit_support_note();

create or replace function public.lx_notify_case_status() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.status is distinct from old.status then
    insert into public.lx_notifications(user_id,kind,title,body,entity_type,entity_id)
      select p.user_id,'case_status','Legal case updated',new.case_number||' is now '||replace(new.status,'_',' '),'case',new.id
      from (values(new.buyer_user_id),(new.seller_user_id)) as p(user_id) where p.user_id is not null;
  end if;
  return new;
end; $$;
drop trigger if exists lx_case_status_notification on public.lx_cases;
create trigger lx_case_status_notification after update of status on public.lx_cases
  for each row execute function public.lx_notify_case_status();

-- <<< LEXTRACK source migration 003_admin_workflows_notifications.sql

-- >>> LEXTRACK source migration 004_live_backend_verification_fixes.sql
-- Follow-up fixes discovered while exercising the deployed LEXTRACK API.

-- Permit authenticated users to resolve the private bucket's metadata. Object
-- access remains controlled by storage.objects RLS policies from migration 002.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('lextrack-private','lextrack-private',false,26214400,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=26214400,allowed_mime_types=excluded.allowed_mime_types;
grant select on storage.buckets to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.lx_documents;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- The previous RPC used NULL to mean "leave the current assignee unchanged",
-- making it impossible for the admin UI to explicitly unassign a conversation.
create or replace function public.lx_admin_assign_support(
  p_conversation uuid,
  p_status text,
  p_priority text default null,
  p_assignee uuid default null,
  p_clear_assignee boolean default false
) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.lx_has_platform_role(array['support_admin']) then
    raise exception 'Support administrator authorization required' using errcode='42501';
  end if;
  if p_status not in ('open','pending','resolved','closed')
    or (p_priority is not null and p_priority not in ('low','normal','high','urgent')) then
    raise exception 'Invalid support state' using errcode='22023';
  end if;
  if p_assignee is not null and not p_clear_assignee and not exists(
    select 1 from public.lx_platform_admins where user_id=p_assignee and active and role in ('support_admin','super_admin')
  ) then raise exception 'Invalid support assignee' using errcode='23514'; end if;
  update public.lx_support_conversations
    set status=p_status,
        priority=coalesce(p_priority,priority),
        assigned_admin_id=case when p_clear_assignee then null when p_assignee is not null then p_assignee else assigned_admin_id end,
        updated_at=now()
    where id=p_conversation;
  if not found then raise exception 'Conversation not found' using errcode='P0002'; end if;
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details)
    values(auth.uid(),'Update support conversation','support_conversation',p_conversation::text,
      jsonb_build_object('status',p_status,'priority',p_priority,'assigned_admin_id',case when p_clear_assignee then null else p_assignee end,'assignee_cleared',p_clear_assignee));
end; $$;
revoke all on function public.lx_admin_assign_support(uuid,text,text,uuid,boolean) from public,anon;
grant execute on function public.lx_admin_assign_support(uuid,text,text,uuid,boolean) to authenticated;

-- <<< LEXTRACK source migration 004_live_backend_verification_fixes.sql

-- >>> LEXTRACK source migration 005_one_time_super_admin_provisioning.sql
-- Lock initial Super Admin enrollment to the trusted database owner.
-- Public clients and service-role API calls cannot execute the setup function.

create unique index if not exists lx_platform_admins_single_super_admin
  on public.lx_platform_admins(role) where role='super_admin';

create or replace function public.lx_provision_super_admin()
returns uuid language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare target_id uuid;
begin
  if auth.uid() is not null then
    raise exception 'Run provisioning only from the trusted Supabase SQL editor' using errcode='42501';
  end if;
  if exists(select 1 from public.lx_platform_admins where role='super_admin') then
    raise exception 'Super Admin provisioning is already complete; this setup cannot be repeated' using errcode='23505';
  end if;
  select id into target_id from auth.users
    where lower(email)='adminlextrack2007@gmail.com' and email_confirmed_at is not null;
  if target_id is null then
    raise exception 'The designated account must first complete verified Supabase Auth sign-up' using errcode='P0002';
  end if;
  insert into public.lx_platform_admins(user_id,role,active)
    values(target_id,'super_admin',true);
  return target_id;
end; $$;

revoke all on function public.lx_provision_super_admin() from public,anon,authenticated,service_role;

-- <<< LEXTRACK source migration 005_one_time_super_admin_provisioning.sql

-- >>> LEXTRACK source migration 006_support_internal_notes_read_grant.sql
-- Allow authenticated staff to read internal support notes only where the
-- existing lx_support_notes_staff_read RLS policy authorizes them.
-- lx_has_platform_role(['support_admin']) includes the active Super Admin.
grant select on public.lx_support_internal_notes to authenticated;

-- <<< LEXTRACK source migration 006_support_internal_notes_read_grant.sql

-- >>> LEXTRACK source migration 007_purchase_only_legal_intake.sql
-- LEXTRACK does not yet have a trusted Affil Homes transaction-type lookup.
-- Do not let an authenticated requester classify a purchase as a rental and
-- create a `not_required` case. Rental transactions remain outside this legal
-- verification intake; the marketplace remains responsible for verifying type.
create or replace function public.lx_create_legal_request(
  p_case_number text,p_transaction_id text,p_property_id text,p_state_code text,p_address text,
  p_transaction_type text,p_requested_service text,p_party_details jsonb default '{}'::jsonb,p_deadline date default null
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare case_id uuid; selected_firm uuid;
begin
  if auth.uid() is null then raise exception 'Sign in is required' using errcode='28000'; end if;
  if not exists(select 1 from public.lx_profiles p where p.id=auth.uid() and p.account_status='active' and p.account_type='buyer') then
    raise exception 'An active buyer account is required to create a purchase request' using errcode='42501';
  end if;
  if p_transaction_type is distinct from 'purchase' then
    raise exception 'Only purchase verification can be submitted through LEXTRACK legal intake; rentals do not create a legal case' using errcode='42501';
  end if;
  if nullif(trim(coalesce(p_case_number,'')),'') is null
     or nullif(trim(coalesce(p_transaction_id,'')),'') is null
     or nullif(trim(coalesce(p_property_id,'')),'') is null
     or nullif(trim(coalesce(p_address,'')),'') is null
     or nullif(trim(coalesce(p_requested_service,'')),'') is null then
    raise exception 'Transaction, property, address, and requested service are required' using errcode='23514';
  end if;
  select a.organization_id into selected_firm from public.lx_firm_state_assignments a
    join public.lx_firms f on f.organization_id=a.organization_id
    where a.state_code=p_state_code and f.application_status='approved';
  if selected_firm is null then raise exception 'No approved firm is assigned to this state' using errcode='23514'; end if;
  insert into public.lx_cases(case_number,marketplace_transaction_id,marketplace_property_id,property_state_code,property_snapshot,buyer_user_id,legal_firm_id,requested_service,status,deadline)
  values(trim(p_case_number),trim(p_transaction_id),trim(p_property_id),p_state_code,
    jsonb_build_object('address',trim(p_address),'transaction_type','purchase',
      'buyer_name',(select display_name from public.lx_profiles where id=auth.uid()),
      'seller_name',nullif(trim(p_party_details->>'seller_name'),''),'party_data_source','requester_entered'),
    auth.uid(),selected_firm,trim(p_requested_service),'awaiting_firm_acceptance',null)
  returning id into case_id;
  insert into public.lx_legal_requests(case_id,requested_by,transaction_type,request_status)
    values(case_id,auth.uid(),'purchase','assigned');
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details)
    values(auth.uid(),'Create legal request','case',case_id::text,jsonb_build_object('transaction_type','purchase','state_code',p_state_code));
  return case_id;
end; $$;
revoke all on function public.lx_create_legal_request(text,text,text,text,text,text,text,jsonb,date) from public,anon;
grant execute on function public.lx_create_legal_request(text,text,text,text,text,text,text,jsonb,date) to authenticated;

-- <<< LEXTRACK source migration 007_purchase_only_legal_intake.sql

-- >>> LEXTRACK source migration 008_assigned_lawyer_case_isolation.sql
-- Limit ordinary lawyer access to cases assigned to that lawyer.
-- Firm administrators/reviewers retain firm-wide case oversight.
-- Apply only after migrations 001-007 in the dedicated LEXTRACK project.
create or replace function public.lx_can_access_case(p_case uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select public.lx_current_user_active() and exists(
    select 1
    from public.lx_cases c
    where c.id=p_case and (
      public.lx_is_platform_admin()
      or c.buyer_user_id=auth.uid()
      or c.seller_user_id=auth.uid()
      or exists(
        select 1 from public.lx_memberships m
        where m.organization_id=c.legal_firm_id
          and m.user_id=auth.uid()
          and m.active
          and (
            m.role in ('firm_admin','reviewer')
            or (m.role='lawyer' and c.assigned_lawyer_id=auth.uid())
          )
      )
    )
  );
$$;
revoke all on function public.lx_can_access_case(uuid) from public,anon;
grant execute on function public.lx_can_access_case(uuid) to authenticated;

-- Financial records are available to firm administrators/reviewers, not all
-- firm members (in particular, not every assigned lawyer).
drop policy if exists lx_firm_payments_admin_read on public.lx_firm_payment_records;
create policy lx_firm_payments_admin_read on public.lx_firm_payment_records
  for select to authenticated
  using (
    public.lx_is_platform_admin()
    or exists(
      select 1 from public.lx_memberships m
      where m.organization_id=lx_firm_payment_records.organization_id
        and m.user_id=auth.uid()
        and m.active
        and m.role in ('firm_admin','reviewer')
    )
  );

-- <<< LEXTRACK source migration 008_assigned_lawyer_case_isolation.sql

-- >>> LEXTRACK source migration 009_expired_firm_routing_guard.sql
-- Do not route new legal work to a partner whose approval has expired.
-- This preserves the purchase-only behavior introduced by migration 007.
create or replace function public.lx_create_legal_request(
  p_case_number text,p_transaction_id text,p_property_id text,p_state_code text,p_address text,
  p_transaction_type text,p_requested_service text,p_party_details jsonb default '{}'::jsonb,p_deadline date default null
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare case_id uuid; selected_firm uuid;
begin
  if auth.uid() is null then raise exception 'Sign in is required' using errcode='28000'; end if;
  if not exists(select 1 from public.lx_profiles p where p.id=auth.uid() and p.account_status='active' and p.account_type='buyer') then
    raise exception 'An active buyer account is required to create a purchase request' using errcode='42501';
  end if;
  if p_transaction_type is distinct from 'purchase' then
    raise exception 'Only purchase verification can be submitted through LEXTRACK legal intake; rentals do not create a legal case' using errcode='42501';
  end if;
  if nullif(trim(coalesce(p_case_number,'')),'') is null
     or nullif(trim(coalesce(p_transaction_id,'')),'') is null
     or nullif(trim(coalesce(p_property_id,'')),'') is null
     or nullif(trim(coalesce(p_address,'')),'') is null
     or nullif(trim(coalesce(p_requested_service,'')),'') is null then
    raise exception 'Transaction, property, address, and requested service are required' using errcode='23514';
  end if;
  select a.organization_id into selected_firm from public.lx_firm_state_assignments a
    join public.lx_firms f on f.organization_id=a.organization_id
    where a.state_code=p_state_code
      and f.application_status='approved'
      and (f.approval_expires_at is null or f.approval_expires_at>=current_date);
  if selected_firm is null then raise exception 'No currently approved firm is assigned to this state' using errcode='23514'; end if;
  insert into public.lx_cases(case_number,marketplace_transaction_id,marketplace_property_id,property_state_code,property_snapshot,buyer_user_id,legal_firm_id,requested_service,status,deadline)
  values(trim(p_case_number),trim(p_transaction_id),trim(p_property_id),p_state_code,
    jsonb_build_object('address',trim(p_address),'transaction_type','purchase',
      'buyer_name',(select display_name from public.lx_profiles where id=auth.uid()),
      'seller_name',nullif(trim(p_party_details->>'seller_name'),''),'party_data_source','requester_entered'),
    auth.uid(),selected_firm,trim(p_requested_service),'awaiting_firm_acceptance',null)
  returning id into case_id;
  insert into public.lx_legal_requests(case_id,requested_by,transaction_type,request_status)
    values(case_id,auth.uid(),'purchase','assigned');
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details)
    values(auth.uid(),'Create legal request','case',case_id::text,jsonb_build_object('transaction_type','purchase','state_code',p_state_code));
  return case_id;
end; $$;
revoke all on function public.lx_create_legal_request(text,text,text,text,text,text,text,jsonb,date) from public,anon;
grant execute on function public.lx_create_legal_request(text,text,text,text,text,text,text,jsonb,date) to authenticated;

-- <<< LEXTRACK source migration 009_expired_firm_routing_guard.sql

-- >>> LEXTRACK source migration 010_case_assignment_notifications.sql
-- Deliver account-scoped in-app notifications for incoming firm work and
-- lawyer assignments. Email delivery remains a separate provider integration.
create or replace function public.lx_notify_case_participants()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if tg_op='INSERT' then
    if new.status='awaiting_firm_acceptance' and new.legal_firm_id is not null then
      insert into public.lx_notifications(user_id,kind,title,body,entity_type,entity_id)
        select m.user_id,'legal_request_assigned','New legal request',
          new.case_number||' is awaiting your firm’s response.','case',new.id
        from public.lx_memberships m
        where m.organization_id=new.legal_firm_id and m.active and m.role in ('firm_admin','reviewer');
    end if;
    if new.assigned_lawyer_id is not null then
      insert into public.lx_notifications(user_id,kind,title,body,entity_type,entity_id)
        values(new.assigned_lawyer_id,'case_assignment','Case assigned',
          new.case_number||' has been assigned to you.','case',new.id);
    end if;
    return new;
  end if;

  if new.legal_firm_id is distinct from old.legal_firm_id
     and new.status='awaiting_firm_acceptance' and new.legal_firm_id is not null then
    insert into public.lx_notifications(user_id,kind,title,body,entity_type,entity_id)
      select m.user_id,'legal_request_assigned','New legal request',
        new.case_number||' is awaiting your firm’s response.','case',new.id
      from public.lx_memberships m
      where m.organization_id=new.legal_firm_id and m.active and m.role in ('firm_admin','reviewer');
  end if;

  if new.assigned_lawyer_id is distinct from old.assigned_lawyer_id
     and new.assigned_lawyer_id is not null then
    insert into public.lx_notifications(user_id,kind,title,body,entity_type,entity_id)
      values(new.assigned_lawyer_id,'case_assignment','Case assigned',
        new.case_number||' has been assigned to you.','case',new.id);
  end if;

  if new.status is distinct from old.status then
    insert into public.lx_notifications(user_id,kind,title,body,entity_type,entity_id)
      select p.user_id,'case_status','Legal case updated',
        new.case_number||' is now '||replace(new.status,'_',' '),'case',new.id
      from (values(new.buyer_user_id),(new.seller_user_id)) as p(user_id)
      where p.user_id is not null;
  end if;
  return new;
end; $$;
revoke all on function public.lx_notify_case_participants() from public,anon,authenticated;

drop trigger if exists lx_case_status_notification on public.lx_cases;
create trigger lx_case_participant_notifications
  after insert or update of legal_firm_id,assigned_lawyer_id,status on public.lx_cases
  for each row execute function public.lx_notify_case_participants();
-- <<< LEXTRACK source migration 010_case_assignment_notifications.sql

-- >>> LEXTRACK source migration 011_affil_homes_integration_foundation.sql
-- LEXTRACK-side integration foundation. No Affil Homes endpoint or live
-- schema is assumed by this migration.

create table public.lx_affil_identity_link_challenges (
  nonce_hash text primary key check (nonce_hash ~ '^[0-9a-f]{64}$'),
  lextrack_user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  assertion_id uuid unique,
  created_at timestamptz not null default now()
);

create table public.lx_affil_identity_links (
  lextrack_user_id uuid primary key references auth.users(id) on delete cascade,
  affil_user_id uuid not null unique,
  status text not null default 'linked' check (status in ('linked', 'revoked')),
  assertion_id uuid not null unique,
  linked_at timestamptz not null default now(),
  revoked_at timestamptz,
  check ((status = 'linked' and revoked_at is null) or (status = 'revoked' and revoked_at is not null))
);

create table public.lx_affil_link_rate_limits (
  lextrack_user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  attempt_count integer not null check (attempt_count > 0)
);

create table public.lx_affil_case_contexts (
  case_id uuid primary key references public.lx_cases(id) on delete cascade,
  affil_transaction_id uuid not null unique,
  affil_property_id uuid not null,
  affil_enquiry_id uuid not null,
  affil_buyer_user_id uuid not null,
  affil_seller_user_id uuid not null,
  context_snapshot jsonb not null check (jsonb_typeof(context_snapshot) = 'object'),
  source_version text not null,
  fetched_at timestamptz not null,
  correlation_id uuid not null,
  created_at timestamptz not null default now()
);

create table public.lx_marketplace_integration_audit (
  id bigint generated always as identity primary key,
  correlation_id uuid not null,
  actor_id uuid references auth.users(id) on delete set null,
  case_id uuid references public.lx_cases(id) on delete set null,
  action text not null check (action in ('link_started', 'link_completed', 'context_requested', 'context_received', 'context_failed', 'clearance_response_issued')),
  outcome text not null,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

alter table public.lx_clearance_decisions add column decision_version integer;
with ranked as (
  select id, row_number() over (partition by case_id order by approved_at, id)::integer as version
  from public.lx_clearance_decisions
)
update public.lx_clearance_decisions d set decision_version = ranked.version
from ranked where ranked.id = d.id;
alter table public.lx_clearance_decisions alter column decision_version set not null;
create unique index lx_clearance_case_version_unique on public.lx_clearance_decisions(case_id, decision_version);

create or replace function public.lx_assign_clearance_decision_version()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform 1 from public.lx_cases where id = new.case_id for update;
  select coalesce(max(decision_version), 0) + 1 into new.decision_version
    from public.lx_clearance_decisions where case_id = new.case_id;
  return new;
end; $$;
revoke all on function public.lx_assign_clearance_decision_version() from public, anon, authenticated;
drop trigger if exists lx_clearance_decision_version on public.lx_clearance_decisions;
create trigger lx_clearance_decision_version
  before insert on public.lx_clearance_decisions
  for each row execute function public.lx_assign_clearance_decision_version();

create or replace function public.lx_complete_affil_identity_link(
  p_nonce_hash text, p_affil_user_id uuid, p_assertion_id uuid, p_lextrack_user_id uuid, p_correlation_id uuid
) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare challenge public.lx_affil_identity_link_challenges;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Service authorization required' using errcode='42501'; end if;
  select * into challenge from public.lx_affil_identity_link_challenges
    where nonce_hash=p_nonce_hash and consumed_at is null and expires_at > now() for update;
  if not found or challenge.lextrack_user_id <> p_lextrack_user_id then
    raise exception 'Link challenge is missing, expired, or belongs to another account' using errcode='42501';
  end if;
  if exists(select 1 from public.lx_affil_identity_links where lextrack_user_id=p_lextrack_user_id or affil_user_id=p_affil_user_id) then
    raise exception 'An account in this identity link is already linked' using errcode='23505';
  end if;
  insert into public.lx_affil_identity_links(lextrack_user_id, affil_user_id, assertion_id)
    values(p_lextrack_user_id, p_affil_user_id, p_assertion_id);
  update public.lx_affil_identity_link_challenges set consumed_at=now(), assertion_id=p_assertion_id where nonce_hash=p_nonce_hash;
  insert into public.lx_marketplace_integration_audit(correlation_id,actor_id,action,outcome,metadata)
    values(p_correlation_id,p_lextrack_user_id,'link_completed','linked',jsonb_build_object('assertionId',p_assertion_id));
end; $$;
revoke all on function public.lx_complete_affil_identity_link(text,uuid,uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.lx_complete_affil_identity_link(text,uuid,uuid,uuid,uuid) to service_role;

create or replace function public.lx_create_affil_identity_link_challenge(
  p_nonce_hash text, p_lextrack_user_id uuid, p_expires_at timestamptz, p_correlation_id uuid
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare v_now timestamptz := clock_timestamp(); v_attempts integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Service authorization required' using errcode='42501'; end if;
  if coalesce(p_nonce_hash,'') !~ '^[0-9a-f]{64}$' or p_expires_at <= v_now or p_expires_at > v_now + interval '10 minutes' then
    raise exception 'Invalid link challenge' using errcode='22023';
  end if;
  if exists(select 1 from public.lx_affil_identity_links where lextrack_user_id=p_lextrack_user_id and status='linked') then
    return false;
  end if;
  perform pg_advisory_xact_lock(pg_catalog.hashtextextended(p_lextrack_user_id::text || ':affil-link', 0));
  insert into public.lx_affil_link_rate_limits(lextrack_user_id,window_started_at,attempt_count)
  values(p_lextrack_user_id,v_now,1)
  on conflict(lextrack_user_id) do update set
    window_started_at=case when lx_affil_link_rate_limits.window_started_at <= v_now - interval '1 hour' then v_now else lx_affil_link_rate_limits.window_started_at end,
    attempt_count=case when lx_affil_link_rate_limits.window_started_at <= v_now - interval '1 hour' then 1 else lx_affil_link_rate_limits.attempt_count + 1 end
  returning attempt_count into v_attempts;
  if v_attempts > 5 then return false; end if;
  if exists(select 1 from public.lx_affil_identity_link_challenges where lextrack_user_id=p_lextrack_user_id and consumed_at is null and expires_at > v_now) then
    return false;
  end if;
  insert into public.lx_affil_identity_link_challenges(nonce_hash,lextrack_user_id,expires_at)
    values(p_nonce_hash,p_lextrack_user_id,p_expires_at);
  insert into public.lx_marketplace_integration_audit(correlation_id,actor_id,action,outcome)
    values(p_correlation_id,p_lextrack_user_id,'link_started','challenge_created');
  return true;
end; $$;
revoke all on function public.lx_create_affil_identity_link_challenge(text,uuid,timestamptz,uuid) from public, anon, authenticated;
grant execute on function public.lx_create_affil_identity_link_challenge(text,uuid,timestamptz,uuid) to service_role;

create or replace function public.lx_store_verified_affil_case_context(
  p_case uuid, p_transaction uuid, p_property uuid, p_enquiry uuid,
  p_buyer uuid, p_seller uuid, p_context jsonb, p_source_version text,
  p_fetched_at timestamptz, p_correlation_id uuid
) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.lx_cases; buyer_link public.lx_affil_identity_links; seller_link public.lx_affil_identity_links;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Service authorization required' using errcode='42501'; end if;
  select * into c from public.lx_cases where id=p_case for update;
  if not found then raise exception 'Case not found' using errcode='P0002'; end if;
  if lower(c.marketplace_transaction_id) <> lower(p_transaction::text)
     or lower(c.marketplace_property_id) <> lower(p_property::text) then
    raise exception 'Affil Homes context does not match the case references' using errcode='23514';
  end if;
  select * into buyer_link from public.lx_affil_identity_links
    where lextrack_user_id=c.buyer_user_id and status='linked';
  if not found or buyer_link.affil_user_id <> p_buyer then
    raise exception 'Affil Homes buyer does not match the linked LEXTRACK buyer' using errcode='42501';
  end if;
  if c.seller_user_id is not null then
    select * into seller_link from public.lx_affil_identity_links
      where lextrack_user_id=c.seller_user_id and status='linked';
    if not found or seller_link.affil_user_id <> p_seller then
      raise exception 'Affil Homes seller does not match the linked LEXTRACK seller' using errcode='42501';
    end if;
  end if;
  if jsonb_typeof(p_context) <> 'object' or nullif(trim(p_source_version),'') is null or p_fetched_at is null then
    raise exception 'Verified context is incomplete' using errcode='23514';
  end if;
  if lower(coalesce(p_context->'transaction'->>'id','')) is distinct from lower(p_transaction::text)
     or lower(coalesce(p_context->'transaction'->>'propertyId','')) is distinct from lower(p_property::text)
     or lower(coalesce(p_context->'transaction'->>'enquiryId','')) is distinct from lower(p_enquiry::text)
     or lower(coalesce(p_context->'transaction'->>'buyerUserId','')) is distinct from lower(p_buyer::text)
     or lower(coalesce(p_context->'transaction'->>'sellerUserId','')) is distinct from lower(p_seller::text)
     or lower(coalesce(p_context->'property'->>'id','')) is distinct from lower(p_property::text)
     or lower(coalesce(p_context->'enquiry'->>'id','')) is distinct from lower(p_enquiry::text)
     or lower(coalesce(p_context->'enquiry'->>'viewerUserId','')) is distinct from lower(p_buyer::text)
     or lower(coalesce(p_context->'buyer'->>'id','')) is distinct from lower(p_buyer::text)
     or lower(coalesce(p_context->'seller'->>'id','')) is distinct from lower(p_seller::text)
     or p_context->'property'->>'listingPurpose' is distinct from 'sale'
     or coalesce(p_context->'property'->>'stateCode','') is distinct from c.property_state_code
     or coalesce(p_context->'transaction'->>'remittanceStatus','') not in ('pending_remittance','remittance_received','disputed')
     or nullif(trim(coalesce(p_context->>'sourceVersion','')),'') is null
     or p_context->>'sourceVersion' is distinct from p_source_version
     or (p_context->>'fetchedAt')::timestamptz is distinct from p_fetched_at then
    raise exception 'Affil Homes context references do not agree' using errcode='23514';
  end if;
  insert into public.lx_affil_case_contexts(
    case_id,affil_transaction_id,affil_property_id,affil_enquiry_id,
    affil_buyer_user_id,affil_seller_user_id,context_snapshot,source_version,fetched_at,correlation_id
  ) values (p_case,p_transaction,p_property,p_enquiry,p_buyer,p_seller,p_context,p_source_version,p_fetched_at,p_correlation_id)
  on conflict (case_id) do update set
    context_snapshot=excluded.context_snapshot,source_version=excluded.source_version,
    fetched_at=excluded.fetched_at,correlation_id=excluded.correlation_id
  where public.lx_affil_case_contexts.affil_transaction_id=excluded.affil_transaction_id
    and public.lx_affil_case_contexts.affil_property_id=excluded.affil_property_id
    and public.lx_affil_case_contexts.affil_enquiry_id=excluded.affil_enquiry_id
    and public.lx_affil_case_contexts.affil_buyer_user_id=excluded.affil_buyer_user_id
    and public.lx_affil_case_contexts.affil_seller_user_id=excluded.affil_seller_user_id;
  if not found then raise exception 'Verified Affil Homes identities cannot be reassigned on an existing case' using errcode='23505'; end if;
  update public.lx_cases set property_snapshot = coalesce(property_snapshot, '{}'::jsonb) || jsonb_build_object(
    'address', nullif(p_context->'property'->>'address',''),
    'buyer_name', nullif(p_context->'buyer'->>'displayName',''),
    'seller_name', nullif(p_context->'seller'->>'displayName',''),
    'party_data_source', 'affil_verified',
    'marketplace_context_status', 'verified',
    'marketplace_context_fetched_at', p_fetched_at
  ) where id=p_case;
  insert into public.lx_marketplace_integration_audit(correlation_id,case_id,action,outcome,metadata)
    values(p_correlation_id,p_case,'context_received','verified',jsonb_build_object('sourceVersion',p_source_version));
end; $$;
revoke all on function public.lx_store_verified_affil_case_context(uuid,uuid,uuid,uuid,uuid,uuid,jsonb,text,timestamptz,uuid) from public, anon, authenticated;
grant execute on function public.lx_store_verified_affil_case_context(uuid,uuid,uuid,uuid,uuid,uuid,jsonb,text,timestamptz,uuid) to service_role;

alter table public.lx_affil_identity_link_challenges enable row level security;
alter table public.lx_affil_identity_links enable row level security;
alter table public.lx_affil_link_rate_limits enable row level security;
alter table public.lx_affil_case_contexts enable row level security;
alter table public.lx_marketplace_integration_audit enable row level security;

revoke all on public.lx_affil_identity_link_challenges, public.lx_affil_identity_links, public.lx_affil_link_rate_limits,
  public.lx_affil_case_contexts, public.lx_marketplace_integration_audit from public, anon, authenticated;
grant all on public.lx_affil_identity_link_challenges, public.lx_affil_identity_links, public.lx_affil_link_rate_limits,
  public.lx_affil_case_contexts, public.lx_marketplace_integration_audit to service_role;
grant select on public.lx_affil_identity_links, public.lx_affil_case_contexts to authenticated;
grant usage, select on sequence public.lx_marketplace_integration_audit_id_seq to service_role;

create policy lx_affil_identity_link_self_read on public.lx_affil_identity_links
  for select to authenticated using (lextrack_user_id=auth.uid());
create policy lx_affil_case_context_case_read on public.lx_affil_case_contexts
  for select to authenticated using (public.lx_can_access_case(case_id));

comment on table public.lx_affil_identity_links is
  'Explicit account links created only after verifying an Affil Homes signed assertion; email matching is not used.';
comment on table public.lx_affil_case_contexts is
  'Authoritative, server-verified Affil Homes context. Only the service role writes; case RLS controls reads.';
comment on table public.lx_marketplace_integration_audit is
  'Metadata-only integration audit. Do not place access tokens or personal context in metadata.';

-- Preserve active-buyer authorization and approved, unexpired firm routing,
-- while retaining submitted references strictly as unverified claims.
create or replace function public.lx_create_legal_request(
  p_case_number text,p_transaction_id text,p_property_id text,p_state_code text,p_address text,
  p_transaction_type text,p_requested_service text,p_party_details jsonb default '{}'::jsonb,p_deadline date default null
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare case_id uuid; selected_firm uuid;
begin
  if auth.uid() is null then raise exception 'Sign in is required' using errcode='28000'; end if;
  if not exists(select 1 from public.lx_profiles p where p.id=auth.uid() and p.account_status='active' and p.account_type='buyer') then
    raise exception 'An active buyer account is required to create a purchase request' using errcode='42501';
  end if;
  if p_transaction_type is distinct from 'purchase' then
    raise exception 'Only purchase verification can be submitted through LEXTRACK legal intake; rentals do not create a legal case' using errcode='42501';
  end if;
  if nullif(trim(coalesce(p_case_number,'')),'') is null
     or nullif(trim(coalesce(p_transaction_id,'')),'') is null
     or nullif(trim(coalesce(p_property_id,'')),'') is null
     or nullif(trim(coalesce(p_address,'')),'') is null
     or nullif(trim(coalesce(p_requested_service,'')),'') is null then
    raise exception 'Transaction, property, address, and requested service are required' using errcode='23514';
  end if;
  select a.organization_id into selected_firm from public.lx_firm_state_assignments a
    join public.lx_firms f on f.organization_id=a.organization_id
    where a.state_code=p_state_code and f.application_status='approved'
      and (f.approval_expires_at is null or f.approval_expires_at>=current_date);
  if selected_firm is null then raise exception 'No currently approved firm is assigned to this state' using errcode='23514'; end if;
  insert into public.lx_cases(case_number,marketplace_transaction_id,marketplace_property_id,property_state_code,property_snapshot,buyer_user_id,legal_firm_id,requested_service,status,deadline)
  values(trim(p_case_number),trim(p_transaction_id),trim(p_property_id),p_state_code,
    jsonb_build_object('address_claimed',trim(p_address),'transaction_type_claimed','purchase',
      'marketplace_context_status','unverified','party_data_source','requester_claimed'),
    auth.uid(),selected_firm,trim(p_requested_service),'awaiting_firm_acceptance',null)
  returning id into case_id;
  insert into public.lx_legal_requests(case_id,requested_by,transaction_type,request_status)
    values(case_id,auth.uid(),'purchase','assigned');
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details)
    values(auth.uid(),'Create legal request','case',case_id::text,jsonb_build_object('transaction_type','purchase','state_code',p_state_code,'marketplace_context','unverified'));
  return case_id;
end; $$;
revoke all on function public.lx_create_legal_request(text,text,text,text,text,text,text,jsonb,date) from public,anon;
grant execute on function public.lx_create_legal_request(text,text,text,text,text,text,text,jsonb,date) to authenticated;

-- <<< LEXTRACK source migration 011_affil_homes_integration_foundation.sql

-- >>> LEXTRACK source migration 012_affil_contract_alignment.sql
-- Align LEXTRACK with Affil Homes migration 043. Apply after 011 in the
-- dedicated LEXTRACK project. This migration does not contact Affil Homes.

alter table public.lx_marketplace_integration_audit
  drop constraint if exists lx_marketplace_integration_audit_action_check;
alter table public.lx_marketplace_integration_audit
  add constraint lx_marketplace_integration_audit_action_check
  check (action in ('link_started','link_completed','link_assertion_issued','context_requested','context_received','context_failed','clearance_response_issued'));

-- Affil owns and confirms the canonical identity link. LEXTRACK only records
-- that it issued a short-lived signed assertion for an Affil challenge.
create table public.lx_affil_assertion_issuances (
  assertion_id uuid primary key,
  lextrack_user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in ('identity_link','legal_context','clearance')),
  challenge_hash text check (challenge_hash is null or challenge_hash ~ '^[0-9a-f]{64}$'),
  challenge_id uuid,
  expires_at timestamptz not null,
  correlation_id uuid not null,
  issued_at timestamptz not null default now(),
  check ((purpose = 'identity_link' and challenge_hash is not null and challenge_id is not null)
      or (purpose in ('legal_context','clearance') and challenge_hash is null and challenge_id is null))
);
create unique index lx_affil_assertion_challenge_once
  on public.lx_affil_assertion_issuances(challenge_hash) where challenge_hash is not null;
alter table public.lx_affil_assertion_issuances enable row level security;
revoke all on public.lx_affil_assertion_issuances from public, anon, authenticated;
grant all on public.lx_affil_assertion_issuances to service_role;

create or replace function public.lx_record_affil_assertion_issuance(
  p_assertion_id uuid, p_lextrack_user_id uuid, p_purpose text,
  p_challenge_hash text, p_challenge_id uuid, p_expires_at timestamptz,
  p_correlation_id uuid
) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'Service authorization required' using errcode='42501'; end if;
  if p_assertion_id is null or p_lextrack_user_id is null or p_correlation_id is null
     or p_expires_at <= now() or p_expires_at > now() + interval '10 minutes'
     or p_purpose not in ('identity_link','legal_context','clearance') then
    raise exception 'Invalid assertion issuance record' using errcode='22023';
  end if;
  if p_purpose='identity_link' and (coalesce(p_challenge_hash,'') !~ '^[0-9a-f]{64}$' or p_challenge_id is null) then
    raise exception 'Invalid Affil Homes challenge reference' using errcode='22023';
  end if;
  if p_purpose in ('legal_context','clearance') and (p_challenge_hash is not null or p_challenge_id is not null) then
    raise exception 'Service assertion cannot be bound to a link challenge' using errcode='22023';
  end if;
  insert into public.lx_affil_assertion_issuances(assertion_id,lextrack_user_id,purpose,challenge_hash,challenge_id,expires_at,correlation_id)
  values(p_assertion_id,p_lextrack_user_id,p_purpose,p_challenge_hash,p_challenge_id,p_expires_at,p_correlation_id);
end; $$;
revoke all on function public.lx_record_affil_assertion_issuance(uuid,uuid,text,text,uuid,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.lx_record_affil_assertion_issuance(uuid,uuid,text,text,uuid,timestamptz,uuid) to service_role;

-- Do not accept the old, reversed LEX-starts/Affil-asserts flow.
revoke all on function public.lx_create_affil_identity_link_challenge(text,uuid,timestamptz,uuid) from service_role;
revoke all on function public.lx_complete_affil_identity_link(text,uuid,uuid,uuid,uuid) from service_role;
comment on table public.lx_affil_identity_links is
  'LEXTRACK-side identity mapping mirror. Rows are written only after a signed Affil identity exchange or confirmed Affil challenge. Affil remains canonical for account linking; this mirror binds an Affil subject to a LEXTRACK buyer/seller account and does not grant access to Affil.';

-- Affil does not currently establish seller identity: transactions have no
-- buyer/seller columns and properties.owner_id is not a legal-seller claim.
alter table public.lx_affil_case_contexts alter column affil_seller_user_id drop not null;

create or replace function public.lx_store_verified_affil_case_context(
  p_case uuid, p_transaction uuid, p_property uuid, p_enquiry uuid,
  p_buyer uuid, p_seller uuid, p_context jsonb, p_source_version text,
  p_fetched_at timestamptz, p_correlation_id uuid
) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.lx_cases;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Service authorization required' using errcode='42501'; end if;
  select * into c from public.lx_cases where id=p_case for update;
  if not found then raise exception 'Case not found' using errcode='P0002'; end if;
  if lower(c.marketplace_transaction_id) <> lower(p_transaction::text)
     or lower(c.marketplace_property_id) <> lower(p_property::text) then
    raise exception 'Affil Homes context does not match the case references' using errcode='23514';
  end if;
  if p_buyer is null or nullif(trim(p_source_version),'') is null or p_fetched_at is null
     or jsonb_typeof(p_context) <> 'object' then
    raise exception 'Verified context is incomplete' using errcode='23514';
  end if;
  if lower(coalesce(p_context->'transaction'->>'id','')) is distinct from lower(p_transaction::text)
     or lower(coalesce(p_context->'transaction'->>'propertyId','')) is distinct from lower(p_property::text)
     or lower(coalesce(p_context->'transaction'->>'enquiryId','')) is distinct from lower(p_enquiry::text)
     or lower(coalesce(p_context->'property'->>'id','')) is distinct from lower(p_property::text)
     or lower(coalesce(p_context->'enquiry'->>'id','')) is distinct from lower(p_enquiry::text)
     or lower(coalesce(p_context->'enquiry'->>'viewerUserId','')) is distinct from lower(p_buyer::text)
     or lower(coalesce(p_context->'buyer'->>'id','')) is distinct from lower(p_buyer::text)
     or (p_seller is not null and lower(coalesce(p_context->'seller'->>'id','')) is distinct from lower(p_seller::text))
     or (p_seller is null and nullif(p_context->'seller'->>'id','') is not null)
     or p_context->'property'->>'listingPurpose' is distinct from 'sale'
     or coalesce(p_context->'property'->>'stateCode','') is distinct from c.property_state_code
     or coalesce(p_context->'transaction'->>'remittanceStatus','') not in ('pending_remittance','remittance_received','disputed')
     or nullif(trim(coalesce(p_context->>'sourceVersion','')),'') is null
     or p_context->>'sourceVersion' is distinct from p_source_version
     or (p_context->>'fetchedAt')::timestamptz is distinct from p_fetched_at then
    raise exception 'Affil Homes context references do not agree' using errcode='23514';
  end if;
  insert into public.lx_affil_case_contexts(
    case_id,affil_transaction_id,affil_property_id,affil_enquiry_id,
    affil_buyer_user_id,affil_seller_user_id,context_snapshot,source_version,fetched_at,correlation_id
  ) values (p_case,p_transaction,p_property,p_enquiry,p_buyer,p_seller,p_context,p_source_version,p_fetched_at,p_correlation_id)
  on conflict (case_id) do update set
    context_snapshot=excluded.context_snapshot,source_version=excluded.source_version,
    fetched_at=excluded.fetched_at,correlation_id=excluded.correlation_id
  where public.lx_affil_case_contexts.affil_transaction_id=excluded.affil_transaction_id
    and public.lx_affil_case_contexts.affil_property_id=excluded.affil_property_id
    and public.lx_affil_case_contexts.affil_enquiry_id=excluded.affil_enquiry_id
    and public.lx_affil_case_contexts.affil_buyer_user_id=excluded.affil_buyer_user_id
    and public.lx_affil_case_contexts.affil_seller_user_id is not distinct from excluded.affil_seller_user_id;
  if not found then raise exception 'Verified Affil Homes identities cannot be reassigned on an existing case' using errcode='23505'; end if;
  update public.lx_cases set property_snapshot = coalesce(property_snapshot, '{}'::jsonb) || jsonb_build_object(
    'address', nullif(p_context->'property'->>'address',''),
    'buyer_name', nullif(p_context->'buyer'->>'displayName',''),
    'seller_name', case when p_seller is null then null else nullif(p_context->'seller'->>'displayName','') end,
    'party_data_source', case when p_seller is null then 'affil_verified_partial' else 'affil_verified' end,
    'marketplace_context_status', case when p_seller is null then 'partial' else 'verified' end,
    'marketplace_context_fetched_at', p_fetched_at
  ) where id=p_case;
  insert into public.lx_marketplace_integration_audit(correlation_id,case_id,action,outcome,metadata)
    values(p_correlation_id,p_case,'context_received','verified',jsonb_build_object('sourceVersion',p_source_version,'sellerIdentityAvailable',p_seller is not null));
end; $$;
revoke all on function public.lx_store_verified_affil_case_context(uuid,uuid,uuid,uuid,uuid,uuid,jsonb,text,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.lx_store_verified_affil_case_context(uuid,uuid,uuid,uuid,uuid,uuid,jsonb,text,timestamptz,uuid) to service_role;

comment on table public.lx_affil_assertion_issuances is
  'Metadata-only record of LEXTRACK-signed assertions. No raw challenge, JWT, secret or external profile payload is stored.';

-- <<< LEXTRACK source migration 012_affil_contract_alignment.sql

-- >>> LEXTRACK source migration 013_legal_workflows.sql
-- Legal report, document review, and declined-case reassignment workflows.
-- All mutations are RPC-mediated and checked against current server-side roles.

alter table public.lx_reports alter column object_path drop not null;
alter table public.lx_reports add column if not exists content jsonb not null default '{}'::jsonb;
alter table public.lx_reports add column if not exists rejection_reason text;
alter table public.lx_reports drop constraint if exists lx_reports_status_check;
alter table public.lx_reports add constraint lx_reports_status_check check (status in ('draft','submitted','approved','rejected','superseded'));
alter table public.lx_documents add column if not exists status text not null default 'pending_review' check(status in ('pending_review','approved','rejected'));
alter table public.lx_documents add column if not exists rejection_reason text;
alter table public.lx_documents add column if not exists reviewed_by uuid references auth.users(id);
alter table public.lx_documents add column if not exists reviewed_at timestamptz;
alter table public.lx_documents add column if not exists supersedes_document_id uuid references public.lx_documents(id);
alter table public.lx_documents add constraint lx_documents_review_state_check check (
  (status='rejected' and nullif(trim(rejection_reason),'') is not null and reviewed_by is not null and reviewed_at is not null)
  or (status<>'rejected' and rejection_reason is null)
);
create unique index if not exists lx_documents_one_resubmission_per_version on public.lx_documents(supersedes_document_id) where supersedes_document_id is not null;

create or replace function public.lx_prepare_case_document()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare prior public.lx_documents;
begin
 if new.case_id is null or not public.lx_can_access_case(new.case_id) then raise exception 'Case access required' using errcode='42501'; end if;
 if new.uploaded_by<>auth.uid() then raise exception 'Document uploader must be the signed-in account' using errcode='42501'; end if;
 if new.bucket_id<>'lextrack-private' or split_part(new.object_path,'/',1)<>new.case_id::text or split_part(new.object_path,'/',2)<>auth.uid()::text then raise exception 'Document storage path must match the private case and uploader scope' using errcode='42501'; end if;
 if new.supersedes_document_id is not null then
  select * into prior from public.lx_documents where id=new.supersedes_document_id and case_id=new.case_id for update;
  if not found or prior.status<>'rejected' or prior.uploaded_by<>new.uploaded_by or prior.document_type<>new.document_type then
   raise exception 'Only the original uploader may resubmit a rejected document of the same type' using errcode='42501'; end if;
  if exists(select 1 from public.lx_documents where supersedes_document_id=prior.id) then raise exception 'A resubmission already exists for this rejected document' using errcode='23505'; end if;
  new.version:=prior.version+1;
 else
  new.version:=1;
 end if;
 new.status:='pending_review';new.rejection_reason:=null;new.reviewed_by:=null;new.reviewed_at:=null;
 insert into public.lx_case_events(case_id,actor_id,action,metadata) values(new.case_id,auth.uid(),'Upload case document',jsonb_build_object('document_id',new.id,'document_type',new.document_type,'version',new.version,'supersedes_document_id',new.supersedes_document_id));
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details) values(auth.uid(),'Upload case document','document',new.id::text,jsonb_build_object('case_id',new.case_id,'version',new.version));
 return new;
end; $$;
revoke all on function public.lx_prepare_case_document() from public,anon,authenticated;
drop trigger if exists lx_prepare_case_document on public.lx_documents;
create trigger lx_prepare_case_document before insert on public.lx_documents for each row execute function public.lx_prepare_case_document();

create table public.lx_case_assignment_history (
  id bigint generated always as identity primary key,
  case_id uuid not null references public.lx_cases(id) on delete cascade,
  previous_firm_id uuid references public.lx_firms(organization_id),
  new_firm_id uuid not null references public.lx_firms(organization_id),
  previous_lawyer_id uuid references auth.users(id),
  new_lawyer_id uuid references auth.users(id),
  reason text not null check(length(trim(reason))>=5),
  actor_id uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.lx_case_assignment_history enable row level security;
revoke all on public.lx_case_assignment_history from public,anon,authenticated;
grant select on public.lx_case_assignment_history to authenticated;
grant all on public.lx_case_assignment_history to service_role;
create policy lx_assignment_history_case_read on public.lx_case_assignment_history
 for select to authenticated using(public.lx_can_access_case(case_id));

create or replace function public.lx_is_approved_legal_practitioner(p_user uuid,p_firm uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.lx_lawyers l join public.lx_firms f on f.organization_id=l.organization_id
  join public.lx_memberships m on m.organization_id=l.organization_id and m.user_id=l.user_id and m.active
  where l.user_id=p_user and l.organization_id=p_firm and l.status='active'
    and nullif(trim(l.bar_number),'') is not null and f.application_status='approved'
    and (f.approval_expires_at is null or f.approval_expires_at>=current_date)
    and m.role in ('lawyer','firm_admin','reviewer'));
$$;
revoke all on function public.lx_is_approved_legal_practitioner(uuid,uuid) from public,anon;
grant execute on function public.lx_is_approved_legal_practitioner(uuid,uuid) to authenticated,service_role;

create or replace function public.lx_save_report(p_case uuid,p_report uuid,p_content jsonb,p_submit boolean default false)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.lx_cases; r public.lx_reports; result_id uuid; next_version integer;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into c from public.lx_cases where id=p_case for update;
 if not found then raise exception 'Case not found' using errcode='P0002'; end if;
 if c.assigned_lawyer_id<>auth.uid() or not public.lx_is_approved_legal_practitioner(auth.uid(),c.legal_firm_id) then
  raise exception 'Only the assigned, approved legal practitioner may author this report' using errcode='42501'; end if;
 if c.status not in ('under_investigation','report_draft','awaiting_review') then raise exception 'Case is not open for report authoring' using errcode='23514'; end if;
 if jsonb_typeof(p_content)<>'object' or nullif(trim(p_content->>'scope'),'') is null
   or nullif(trim(p_content->>'findings'),'') is null or nullif(trim(p_content->>'limitations'),'') is null then
   raise exception 'Scope, findings, and limitations are required' using errcode='23514'; end if;
 if p_report is null then
  select coalesce(max(version),0)+1 into next_version from public.lx_reports where case_id=p_case;
  insert into public.lx_reports(case_id,version,status,object_path,authored_by,content)
   values(p_case,next_version,'draft',null,auth.uid(),p_content) returning id into result_id;
 else
  select * into r from public.lx_reports where id=p_report and case_id=p_case for update;
  if not found or r.authored_by<>auth.uid() or r.status not in ('draft','rejected') then raise exception 'Report cannot be edited by this account' using errcode='42501'; end if;
  update public.lx_reports set content=p_content,status='draft',rejection_reason=null where id=p_report returning id into result_id;
 end if;
 update public.lx_cases set report_version=(select max(version) from public.lx_reports where case_id=p_case),status='report_draft' where id=p_case;
 if p_submit then update public.lx_cases set status='awaiting_review' where id=p_case; end if;
 insert into public.lx_case_events(case_id,actor_id,action,from_status,to_status,metadata)
  values(p_case,auth.uid(),case when p_submit then 'Submit report for review' else 'Save report draft' end,c.status,
   case when p_submit then 'awaiting_review' else 'report_draft' end,jsonb_build_object('report_id',result_id));
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details)
  values(auth.uid(),case when p_submit then 'Submit legal report' else 'Save legal report' end,'report',result_id::text,jsonb_build_object('case_id',p_case));
 if p_submit then update public.lx_reports set status='submitted' where id=result_id; end if;
 return result_id;
end; $$;

create or replace function public.lx_valid_transition(old_status text,new_status text) returns boolean language sql immutable as $$
 select (old_status,new_status) in (
 ('requested','awaiting_firm_acceptance'),('requested','accepted'),('requested','cancelled'),
 ('awaiting_firm_acceptance','accepted'),('awaiting_firm_acceptance','cancelled'),('awaiting_firm_acceptance','awaiting_firm_acceptance'),
 ('accepted','in_progress'),('accepted','awaiting_documents'),('accepted','cancelled'),
 ('in_progress','awaiting_documents'),('in_progress','awaiting_additional_information'),('in_progress','under_investigation'),
 ('awaiting_documents','in_progress'),('awaiting_documents','under_investigation'),('awaiting_documents','cancelled'),
 ('awaiting_additional_information','in_progress'),('awaiting_additional_information','under_investigation'),('awaiting_additional_information','cancelled'),
 ('under_investigation','report_draft'),('under_investigation','awaiting_documents'),('under_investigation','disputed'),
 ('report_draft','awaiting_review'),('report_draft','under_investigation'),
 ('awaiting_review','cleared'),('awaiting_review','cleared_with_conditions'),('awaiting_review','not_cleared'),('awaiting_review','report_draft'),
 ('not_cleared','awaiting_firm_acceptance'),('cleared_with_conditions','cleared'),('cleared_with_conditions','disputed'),
 ('disputed','under_investigation'),('disputed','not_cleared')
 );
$$;
revoke all on function public.lx_valid_transition(text,text) from public,anon;
grant execute on function public.lx_valid_transition(text,text) to authenticated,service_role;
revoke all on function public.lx_save_report(uuid,uuid,jsonb,boolean) from public,anon;
grant execute on function public.lx_save_report(uuid,uuid,jsonb,boolean) to authenticated;

create or replace function public.lx_review_report(p_report uuid,p_decision text,p_reason text,p_outcome text default null,p_conditions jsonb default '[]'::jsonb)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.lx_reports; c public.lx_cases; latest uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into r from public.lx_reports where id=p_report for update;
 if not found then raise exception 'Report not found' using errcode='P0002'; end if;
 select * into c from public.lx_cases where id=r.case_id for update;
 if not public.lx_is_approved_legal_practitioner(auth.uid(),c.legal_firm_id) or c.assigned_lawyer_id=auth.uid()
   or r.authored_by=auth.uid() then raise exception 'An independent approved legal practitioner must review this report' using errcode='42501'; end if;
 if r.status<>'submitted' or c.status<>'awaiting_review' then raise exception 'Report is not awaiting review' using errcode='23514'; end if;
 if p_decision='reject' then
  if length(trim(coalesce(p_reason,'')))<5 then raise exception 'A rejection reason of at least five characters is required' using errcode='23514'; end if;
  update public.lx_reports set status='rejected',rejection_reason=trim(p_reason),reviewed_by=auth.uid(),reviewed_at=now() where id=p_report;
  update public.lx_cases set status='report_draft' where id=c.id;
  insert into public.lx_case_events(case_id,actor_id,action,from_status,to_status,metadata) values(c.id,auth.uid(),'Reject legal report','awaiting_review','report_draft',jsonb_build_object('report_id',p_report,'reason',trim(p_reason)));
 elsif p_decision='approve' then
  if p_outcome is null or p_outcome not in ('cleared','cleared_with_conditions','not_cleared') then raise exception 'A valid legal outcome is required' using errcode='23514'; end if;
  if p_outcome='cleared_with_conditions' and (jsonb_typeof(coalesce(p_conditions,'null'::jsonb))<>'array' or jsonb_array_length(coalesce(p_conditions,'[]'::jsonb))=0) then raise exception 'Conditional clearance requires recorded conditions' using errcode='23514'; end if;
  if p_outcome<>'cleared_with_conditions' and jsonb_array_length(coalesce(p_conditions,'[]'::jsonb))<>0 then raise exception 'Conditions are only valid for conditional clearance' using errcode='23514'; end if;
  select id into latest from public.lx_clearance_decisions where case_id=c.id order by approved_at desc limit 1;
  update public.lx_reports set status='approved',reviewed_by=auth.uid(),reviewed_at=now() where id=p_report;
  perform set_config('lextrack.clearance_rpc','on',true);
  insert into public.lx_clearance_decisions(case_id,outcome,conditions,approving_lawyer,report_id,supersedes,decision_note)
   values(c.id,p_outcome,coalesce(p_conditions,'[]'::jsonb),auth.uid(),p_report,latest,trim(coalesce(p_reason,'Report approved by independent reviewer')));
  update public.lx_cases set status=p_outcome where id=c.id;
  insert into public.lx_case_events(case_id,actor_id,action,from_status,to_status,metadata) values(c.id,auth.uid(),'Approve report and record legal decision',c.status,p_outcome,jsonb_build_object('report_id',p_report,'outcome',p_outcome));
 else raise exception 'Decision must be approve or reject' using errcode='22023'; end if;
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,reason,details)
  values(auth.uid(),case when p_decision='approve' then 'Approve legal report' else 'Reject legal report' end,'report',p_report::text,nullif(trim(p_reason),''),jsonb_build_object('case_id',c.id,'decision',p_decision,'outcome',p_outcome));
end; $$;
revoke all on function public.lx_review_report(uuid,text,text,text,jsonb) from public,anon;
grant execute on function public.lx_review_report(uuid,text,text,text,jsonb) to authenticated;

create or replace function public.lx_review_case_document(p_document uuid,p_decision text,p_reason text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.lx_documents; c public.lx_cases;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into d from public.lx_documents where id=p_document for update;
 if not found then raise exception 'Document not found' using errcode='P0002'; end if;
 select * into c from public.lx_cases where id=d.case_id for update;
 if c.assigned_lawyer_id<>auth.uid() or not public.lx_is_approved_legal_practitioner(auth.uid(),c.legal_firm_id) then raise exception 'Only the assigned approved legal practitioner may review this document' using errcode='42501'; end if;
 if d.status<>'pending_review' then raise exception 'Document is no longer pending review' using errcode='23514'; end if;
 if p_decision='reject' and length(trim(coalesce(p_reason,'')))<5 then raise exception 'A rejection reason of at least five characters is required' using errcode='23514'; end if;
 if p_decision not in ('approve','reject') then raise exception 'Decision must be approve or reject' using errcode='22023'; end if;
 update public.lx_documents set status=case when p_decision='approve' then 'approved' else 'rejected' end,
  rejection_reason=case when p_decision='reject' then trim(p_reason) else null end,reviewed_by=auth.uid(),reviewed_at=now() where id=p_document;
 insert into public.lx_case_events(case_id,actor_id,action,metadata) values(c.id,auth.uid(),case when p_decision='approve' then 'Approve case document' else 'Reject case document' end,jsonb_build_object('document_id',p_document,'reason',nullif(trim(p_reason),'')));
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,reason,details) values(auth.uid(),case when p_decision='approve' then 'Approve case document' else 'Reject case document' end,'document',p_document::text,nullif(trim(p_reason),''),jsonb_build_object('case_id',c.id));
end; $$;
revoke all on function public.lx_review_case_document(uuid,text,text) from public,anon;
grant execute on function public.lx_review_case_document(uuid,text,text) to authenticated;

create or replace function public.lx_reassign_declined_case(p_case uuid,p_firm uuid,p_lawyer uuid,p_reason text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.lx_cases; target public.lx_firms;
begin
 if auth.uid() is null or not public.lx_is_super_admin() then raise exception 'Super Admin authorization required' using errcode='42501'; end if;
 if length(trim(coalesce(p_reason,'')))<5 then raise exception 'A reassignment reason of at least five characters is required' using errcode='23514'; end if;
 select * into c from public.lx_cases where id=p_case for update;
 if not found then raise exception 'Case not found' using errcode='P0002'; end if;
 if c.status not in ('not_cleared','awaiting_firm_acceptance','requested') then raise exception 'Only declined or unaccepted cases can be reassigned' using errcode='23514'; end if;
 select * into target from public.lx_firms where organization_id=p_firm and application_status='approved' and (approval_expires_at is null or approval_expires_at>=current_date);
 if not found then raise exception 'Target firm is not currently approved' using errcode='23514'; end if;
 if not exists(select 1 from public.lx_firm_state_assignments where state_code=c.property_state_code and organization_id=p_firm) then raise exception 'Target firm is not assigned to the case jurisdiction' using errcode='23514'; end if;
 if p_lawyer is not null and not public.lx_is_approved_legal_practitioner(p_lawyer,p_firm) then raise exception 'Target practitioner is not active and eligible at the target firm' using errcode='23514'; end if;
 insert into public.lx_case_assignment_history(case_id,previous_firm_id,new_firm_id,previous_lawyer_id,new_lawyer_id,reason,actor_id)
 values(p_case,c.legal_firm_id,p_firm,c.assigned_lawyer_id,p_lawyer,trim(p_reason),auth.uid());
 update public.lx_cases set legal_firm_id=p_firm,assigned_lawyer_id=p_lawyer,status='awaiting_firm_acceptance' where id=p_case;
 insert into public.lx_case_events(case_id,actor_id,action,from_status,to_status,metadata) values(p_case,auth.uid(),'Reassign declined or unaccepted case',c.status,'awaiting_firm_acceptance',jsonb_build_object('previous_firm_id',c.legal_firm_id,'new_firm_id',p_firm,'previous_lawyer_id',c.assigned_lawyer_id,'new_lawyer_id',p_lawyer,'reason',trim(p_reason)));
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,reason,details) values(auth.uid(),'Reassign declined or unaccepted case','case',p_case::text,trim(p_reason),jsonb_build_object('previous_firm_id',c.legal_firm_id,'new_firm_id',p_firm,'new_lawyer_id',p_lawyer));
end; $$;
revoke all on function public.lx_reassign_declined_case(uuid,uuid,uuid,text) from public,anon;
grant execute on function public.lx_reassign_declined_case(uuid,uuid,uuid,text) to authenticated;

-- Reports can only be created or modified through the authorization-checked RPCs.
revoke insert,update,delete on public.lx_reports from public,anon,authenticated;
grant select on public.lx_reports to authenticated;

comment on table public.lx_case_assignment_history is 'Append-only assignment history written by the authorized reassignment RPC.';
comment on column public.lx_reports.content is 'Structured report content entered by the assigned practitioner; never inferred from unverified marketplace claims.';

-- <<< LEXTRACK source migration 013_legal_workflows.sql

-- >>> LEXTRACK source migration 014_case_evidence_and_report_sections.sql
-- Case-specific evidence requirements and complete structured report sections.
-- Legal practitioners set the evidence checklist for each matter; no universal
-- document requirement is inferred by the platform.

create table public.lx_case_document_requirements (
 id uuid primary key default gen_random_uuid(),
 case_id uuid not null references public.lx_cases(id) on delete cascade,
 document_type text not null check(length(trim(document_type)) between 2 and 100),
 details text not null check(length(trim(details)) between 3 and 1200),
 required boolean not null default true,
 requested_by uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
create unique index lx_case_document_requirement_type_unique
 on public.lx_case_document_requirements(case_id,lower(trim(document_type)));
alter table public.lx_case_document_requirements enable row level security;
revoke all on public.lx_case_document_requirements from public,anon,authenticated;
grant select on public.lx_case_document_requirements to authenticated;
grant all on public.lx_case_document_requirements to service_role;
create policy lx_case_document_requirements_read on public.lx_case_document_requirements
 for select to authenticated using(public.lx_can_access_case(case_id));

create or replace function public.lx_request_case_document(p_case uuid,p_document_type text,p_details text,p_required boolean default true)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.lx_cases; requirement_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into c from public.lx_cases where id=p_case for update;
 if not found then raise exception 'Case not found' using errcode='P0002'; end if;
 if c.assigned_lawyer_id<>auth.uid() or not public.lx_is_approved_legal_practitioner(auth.uid(),c.legal_firm_id) then
  raise exception 'Only the assigned approved legal practitioner may set case evidence requirements' using errcode='42501'; end if;
 if length(trim(coalesce(p_document_type,''))) not between 2 and 100 or length(trim(coalesce(p_details,''))) not between 3 and 1200 then
  raise exception 'Document category and review instructions are required' using errcode='23514'; end if;
 insert into public.lx_case_document_requirements(case_id,document_type,details,required,requested_by)
  values(p_case,trim(p_document_type),trim(p_details),coalesce(p_required,true),auth.uid())
  on conflict(case_id,lower(trim(document_type))) do update set details=excluded.details,required=excluded.required,requested_by=excluded.requested_by
  returning id into requirement_id;
 insert into public.lx_case_events(case_id,actor_id,action,metadata)
  values(p_case,auth.uid(),'Set case evidence requirement',jsonb_build_object('requirement_id',requirement_id,'document_type',trim(p_document_type),'required',coalesce(p_required,true)));
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details)
  values(auth.uid(),'Set case evidence requirement','case',p_case::text,jsonb_build_object('requirement_id',requirement_id,'document_type',trim(p_document_type),'required',coalesce(p_required,true)));
 return requirement_id;
end; $$;
revoke all on function public.lx_request_case_document(uuid,text,text,boolean) from public,anon;
grant execute on function public.lx_request_case_document(uuid,text,text,boolean) to authenticated;

alter table public.lx_documents add column if not exists requirement_id uuid references public.lx_case_document_requirements(id);
create or replace function public.lx_prepare_case_document()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare prior public.lx_documents; requirement public.lx_case_document_requirements;
begin
 if new.case_id is null or not public.lx_can_access_case(new.case_id) then raise exception 'Case access required' using errcode='42501'; end if;
 if new.uploaded_by<>auth.uid() then raise exception 'Document uploader must be the signed-in account' using errcode='42501'; end if;
 if new.bucket_id<>'lextrack-private' or split_part(new.object_path,'/',1)<>new.case_id::text or split_part(new.object_path,'/',2)<>auth.uid()::text then raise exception 'Document storage path must match the private case and uploader scope' using errcode='42501'; end if;
 if new.requirement_id is not null then
  select * into requirement from public.lx_case_document_requirements where id=new.requirement_id and case_id=new.case_id;
  if not found or lower(trim(requirement.document_type))<>lower(trim(new.document_type)) then raise exception 'Selected evidence requirement does not match this case document' using errcode='23514'; end if;
 end if;
 if new.supersedes_document_id is not null then
  select * into prior from public.lx_documents where id=new.supersedes_document_id and case_id=new.case_id for update;
  if not found or prior.status<>'rejected' or prior.uploaded_by<>new.uploaded_by or prior.document_type<>new.document_type then raise exception 'Only the original uploader may resubmit a rejected document of the same type' using errcode='42501'; end if;
  if exists(select 1 from public.lx_documents where supersedes_document_id=prior.id) then raise exception 'A resubmission already exists for this rejected document' using errcode='23505'; end if;
  new.version:=prior.version+1;
 else new.version:=1; end if;
 new.status:='pending_review';new.rejection_reason:=null;new.reviewed_by:=null;new.reviewed_at:=null;
 insert into public.lx_case_events(case_id,actor_id,action,metadata) values(new.case_id,auth.uid(),'Upload case document',jsonb_build_object('document_id',new.id,'document_type',new.document_type,'requirement_id',new.requirement_id,'version',new.version,'supersedes_document_id',new.supersedes_document_id));
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details) values(auth.uid(),'Upload case document','document',new.id::text,jsonb_build_object('case_id',new.case_id,'requirement_id',new.requirement_id,'version',new.version));
 return new;
end; $$;

create or replace function public.lx_validate_report_content(p_case uuid,p_content jsonb)
returns boolean language plpgsql stable security definer set search_path=public,pg_temp as $$
declare ids jsonb; item jsonb;
begin
 if jsonb_typeof(p_content)<>'object' then return false; end if;
 if exists(select 1 from unnest(array['scope','findings','limitations','document_review_summary','ownership_title_history','survey_findings','location_findings','encroachment_findings']) as sections(key)
   where nullif(trim(p_content->>key),'') is null) then return false; end if;
 ids:=coalesce(p_content->'evidence_document_ids','[]'::jsonb);
 if jsonb_typeof(ids)<>'array' then return false; end if;
 for item in select value from jsonb_array_elements(ids) loop
  if jsonb_typeof(item)<>'string' or not exists(select 1 from public.lx_documents d where d.id=(item#>>'{}')::uuid and d.case_id=p_case) then return false; end if;
 end loop;
 return true;
exception when invalid_text_representation then return false;
end; $$;
revoke all on function public.lx_validate_report_content(uuid,jsonb) from public,anon,authenticated;

create or replace function public.lx_save_report(p_case uuid,p_report uuid,p_content jsonb,p_submit boolean default false)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.lx_cases; r public.lx_reports; result_id uuid; next_version integer;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into c from public.lx_cases where id=p_case for update;
 if not found then raise exception 'Case not found' using errcode='P0002'; end if;
 if c.assigned_lawyer_id<>auth.uid() or not public.lx_is_approved_legal_practitioner(auth.uid(),c.legal_firm_id) then raise exception 'Only the assigned, approved legal practitioner may author this report' using errcode='42501'; end if;
 if c.status not in ('under_investigation','report_draft') then raise exception 'Case is not open for report authoring' using errcode='23514'; end if;
 if not public.lx_validate_report_content(p_case,p_content) then raise exception 'Complete each report assessment section and link only evidence belonging to this case' using errcode='23514'; end if;
 if p_report is null then
  select coalesce(max(version),0)+1 into next_version from public.lx_reports where case_id=p_case;
  insert into public.lx_reports(case_id,version,status,object_path,authored_by,content) values(p_case,next_version,'draft',null,auth.uid(),p_content) returning id into result_id;
 else
  select * into r from public.lx_reports where id=p_report and case_id=p_case for update;
  if not found or r.authored_by<>auth.uid() or r.status not in ('draft','rejected') then raise exception 'Report cannot be edited by this account' using errcode='42501'; end if;
  update public.lx_reports set content=p_content,status='draft',rejection_reason=null where id=p_report returning id into result_id;
 end if;
 update public.lx_cases set report_version=(select max(version) from public.lx_reports where case_id=p_case),status='report_draft' where id=p_case;
 if p_submit then update public.lx_cases set status='awaiting_review' where id=p_case; end if;
 insert into public.lx_case_events(case_id,actor_id,action,from_status,to_status,metadata) values(p_case,auth.uid(),case when p_submit then 'Submit report for review' else 'Save report draft' end,c.status,case when p_submit then 'awaiting_review' else 'report_draft' end,jsonb_build_object('report_id',result_id));
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details) values(auth.uid(),case when p_submit then 'Submit legal report' else 'Save legal report' end,'report',result_id::text,jsonb_build_object('case_id',p_case));
 if p_submit then update public.lx_reports set status='submitted' where id=result_id; end if;
 return result_id;
end; $$;
revoke all on function public.lx_save_report(uuid,uuid,jsonb,boolean) from public,anon;
grant execute on function public.lx_save_report(uuid,uuid,jsonb,boolean) to authenticated;

create or replace function public.lx_review_report(p_report uuid,p_decision text,p_reason text,p_outcome text default null,p_conditions jsonb default '[]'::jsonb)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.lx_reports; c public.lx_cases; latest uuid; structured_conditions jsonb:='[]'::jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into r from public.lx_reports where id=p_report for update;
 if not found then raise exception 'Report not found' using errcode='P0002'; end if;
 select * into c from public.lx_cases where id=r.case_id for update;
 if not public.lx_is_approved_legal_practitioner(auth.uid(),c.legal_firm_id) or c.assigned_lawyer_id=auth.uid() or r.authored_by=auth.uid() then
  raise exception 'An independent approved legal practitioner must review this report' using errcode='42501'; end if;
 if r.status<>'submitted' or c.status<>'awaiting_review' then raise exception 'Report is not awaiting review' using errcode='23514'; end if;
 if p_decision='reject' then
  if length(trim(coalesce(p_reason,'')))<5 then raise exception 'A rejection reason of at least five characters is required' using errcode='23514'; end if;
  update public.lx_reports set status='rejected',rejection_reason=trim(p_reason),reviewed_by=auth.uid(),reviewed_at=now() where id=p_report;
  update public.lx_cases set status='report_draft' where id=c.id;
  insert into public.lx_case_events(case_id,actor_id,action,from_status,to_status,metadata) values(c.id,auth.uid(),'Reject legal report','awaiting_review','report_draft',jsonb_build_object('report_id',p_report,'reason',trim(p_reason)));
 elsif p_decision='approve' then
  if p_outcome is null or p_outcome not in ('cleared','cleared_with_conditions','not_cleared') then raise exception 'A valid legal outcome is required' using errcode='23514'; end if;
  if p_outcome='cleared_with_conditions' then
   if coalesce(jsonb_typeof(p_conditions),'')<>'array' then raise exception 'Conditional clearance conditions must be an array' using errcode='23514'; end if;
   if jsonb_array_length(p_conditions)=0 or exists(select 1 from jsonb_array_elements(p_conditions) as t(item) where jsonb_typeof(item)<>'string' or nullif(trim(item#>>'{}'),'') is null) then raise exception 'Conditional clearance requires described conditions' using errcode='23514'; end if;
   select jsonb_agg(jsonb_build_object('id',gen_random_uuid()::text,'text',trim(item#>>'{}'))) into structured_conditions from jsonb_array_elements(p_conditions) as t(item);
  elsif p_conditions is not null and p_conditions<>'[]'::jsonb then raise exception 'Conditions are only valid for conditional clearance' using errcode='23514'; end if;
  select id into latest from public.lx_clearance_decisions where case_id=c.id order by approved_at desc limit 1;
  update public.lx_reports set status='approved',reviewed_by=auth.uid(),reviewed_at=now() where id=p_report;
  perform set_config('lextrack.clearance_rpc','on',true);
  insert into public.lx_clearance_decisions(case_id,outcome,conditions,approving_lawyer,report_id,supersedes,decision_note)
   values(c.id,p_outcome,structured_conditions,auth.uid(),p_report,latest,trim(coalesce(p_reason,'Report approved by independent reviewer')));
  update public.lx_cases set status=p_outcome where id=c.id;
  insert into public.lx_case_events(case_id,actor_id,action,from_status,to_status,metadata) values(c.id,auth.uid(),'Approve report and record legal decision',c.status,p_outcome,jsonb_build_object('report_id',p_report,'outcome',p_outcome,'conditions',structured_conditions));
 else raise exception 'Decision must be approve or reject' using errcode='22023'; end if;
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,reason,details)
  values(auth.uid(),case when p_decision='approve' then 'Approve legal report' else 'Reject legal report' end,'report',p_report::text,nullif(trim(p_reason),''),jsonb_build_object('case_id',c.id,'decision',p_decision,'outcome',p_outcome));
end; $$;
revoke all on function public.lx_review_report(uuid,text,text,text,jsonb) from public,anon;
grant execute on function public.lx_review_report(uuid,text,text,text,jsonb) to authenticated;


-- <<< LEXTRACK source migration 014_case_evidence_and_report_sections.sql

-- >>> LEXTRACK source migration 015_legal_fee_quotes.sql
-- Itemized legal-service quotations and buyer response workflow.
-- Quote records do not create a payment or claim that funds were transferred.

create table public.lx_legal_fee_quotes (
 id uuid primary key default gen_random_uuid(),
 case_id uuid not null references public.lx_cases(id) on delete cascade,
 version integer not null check(version>0),
 currency text not null default 'NGN' check(currency='NGN'),
 items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items)>0),
 total_amount numeric(14,2) not null check(total_amount>0),
 status text not null check(status in ('offered','accepted','rejected','superseded')),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 responded_by uuid references auth.users(id),
 responded_at timestamptz,
 response_reason text,
 unique(case_id,version),
 check((status in ('accepted','rejected') and responded_by is not null and responded_at is not null)
    or (status in ('offered','superseded') and responded_by is null and responded_at is null))
);
create index lx_fee_quotes_case_latest_idx on public.lx_legal_fee_quotes(case_id,version desc);
alter table public.lx_legal_fee_quotes enable row level security;
revoke all on public.lx_legal_fee_quotes from public,anon,authenticated;
grant select on public.lx_legal_fee_quotes to authenticated;
grant all on public.lx_legal_fee_quotes to service_role;
create policy lx_fee_quotes_case_read on public.lx_legal_fee_quotes for select to authenticated using(public.lx_can_access_case(case_id));

create or replace function public.lx_create_fee_quote(p_case uuid,p_items jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.lx_cases; quote_id uuid; next_version integer; total numeric(14,2);
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into c from public.lx_cases where id=p_case for update;
 if not found then raise exception 'Case not found' using errcode='P0002'; end if;
 if not exists(select 1 from public.lx_memberships m join public.lx_firms f on f.organization_id=m.organization_id where m.organization_id=c.legal_firm_id and m.user_id=auth.uid() and m.active and m.role in ('firm_admin','reviewer') and f.application_status='approved' and (f.approval_expires_at is null or f.approval_expires_at>=current_date)) then
  raise exception 'Only an authorized firm administrator or reviewer may quote this case' using errcode='42501'; end if;
 if coalesce(jsonb_typeof(p_items),'')<>'array' then raise exception 'Itemized legal services must be an array' using errcode='23514'; end if;
 if jsonb_array_length(p_items)=0 then raise exception 'At least one itemized legal service is required' using errcode='23514'; end if;
 if exists(select 1 from jsonb_array_elements(p_items) as t(item) where jsonb_typeof(item)<>'object' or nullif(trim(item->>'description'),'') is null or case when coalesce(item->>'amount','') ~ '^([0-9]+)(\.[0-9]{1,2})?$' then (item->>'amount')::numeric<=0 else true end) then
  raise exception 'Each quote item requires a description and positive NGN amount' using errcode='23514'; end if;
 select round(sum((item->>'amount')::numeric),2) into total from jsonb_array_elements(p_items) as t(item);
 if total<=0 then raise exception 'Quotation total must be positive' using errcode='23514'; end if;
 if exists(select 1 from public.lx_legal_fee_quotes where case_id=p_case and status='accepted') then raise exception 'An accepted quotation cannot be revised' using errcode='23514'; end if;
 update public.lx_legal_fee_quotes set status='superseded' where case_id=p_case and status='offered';
 select coalesce(max(version),0)+1 into next_version from public.lx_legal_fee_quotes where case_id=p_case;
 insert into public.lx_legal_fee_quotes(case_id,version,items,total_amount,status,created_by)
  values(p_case,next_version,p_items,total,'offered',auth.uid()) returning id into quote_id;
 update public.lx_cases set quotation_amount=total where id=p_case;
 insert into public.lx_case_events(case_id,actor_id,action,metadata) values(p_case,auth.uid(),'Issue itemized legal fee quotation',jsonb_build_object('quote_id',quote_id,'version',next_version,'total_amount',total,'currency','NGN'));
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details) values(auth.uid(),'Issue legal fee quotation','case',p_case::text,jsonb_build_object('quote_id',quote_id,'version',next_version,'total_amount',total));
 if c.buyer_user_id is not null then insert into public.lx_notifications(user_id,kind,title,body,entity_type,entity_id) values(c.buyer_user_id,'fee_quote','Legal service quotation available','An itemized legal service quotation is available for case '||c.case_number||'.','case',p_case); end if;
 return quote_id;
end; $$;
revoke all on function public.lx_create_fee_quote(uuid,jsonb) from public,anon;
grant execute on function public.lx_create_fee_quote(uuid,jsonb) to authenticated;

create or replace function public.lx_respond_to_fee_quote(p_quote uuid,p_accept boolean,p_reason text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare q public.lx_legal_fee_quotes; c public.lx_cases;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_accept is null then raise exception 'Acceptance decision is required' using errcode='22023'; end if;
 select * into q from public.lx_legal_fee_quotes where id=p_quote for update;
 if not found then raise exception 'Quotation not found' using errcode='P0002'; end if;
 select * into c from public.lx_cases where id=q.case_id for update;
 if c.buyer_user_id is distinct from auth.uid() then raise exception 'Only the case buyer may respond to this quotation' using errcode='42501'; end if;
 if q.status<>'offered' or q.version<>(select max(version) from public.lx_legal_fee_quotes where case_id=q.case_id) then raise exception 'This quotation is no longer current' using errcode='23514'; end if;
 if not p_accept and length(trim(coalesce(p_reason,'')))<3 then raise exception 'Provide a reason when declining a quotation' using errcode='23514'; end if;
 update public.lx_legal_fee_quotes set status=case when p_accept then 'accepted' else 'rejected' end,
  responded_by=auth.uid(),responded_at=now(),response_reason=case when p_accept then null else trim(p_reason) end where id=p_quote;
 insert into public.lx_case_events(case_id,actor_id,action,metadata) values(q.case_id,auth.uid(),case when p_accept then 'Accept legal fee quotation' else 'Decline legal fee quotation' end,jsonb_build_object('quote_id',p_quote,'version',q.version,'reason',case when p_accept then null else trim(p_reason) end));
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,reason,details) values(auth.uid(),case when p_accept then 'Accept legal fee quotation' else 'Decline legal fee quotation' end,'case',q.case_id::text,nullif(trim(p_reason),''),jsonb_build_object('quote_id',p_quote,'version',q.version,'amount',q.total_amount));
 insert into public.lx_notifications(user_id,kind,title,body,entity_type,entity_id)
  select m.user_id,'fee_quote_response','Buyer responded to quotation',case when p_accept then 'The buyer accepted the quotation for case ' else 'The buyer declined the quotation for case ' end||c.case_number,'case',q.case_id
  from public.lx_memberships m where m.organization_id=c.legal_firm_id and m.active and m.role in ('firm_admin','reviewer');
 -- Quote acceptance does not set payment status or create a payment record.
end; $$;
revoke all on function public.lx_respond_to_fee_quote(uuid,boolean,text) from public,anon;
grant execute on function public.lx_respond_to_fee_quote(uuid,boolean,text) to authenticated;


-- <<< LEXTRACK source migration 015_legal_fee_quotes.sql

-- >>> LEXTRACK source migration 016_case_messages.sql
-- Realtime case communication limited by existing case-access authorization.
create table public.lx_case_messages (
 id uuid primary key default gen_random_uuid(),
 case_id uuid not null references public.lx_cases(id) on delete cascade,
 sender_id uuid not null references auth.users(id),
 content text not null check(length(trim(content)) between 1 and 10000),
 created_at timestamptz not null default now()
);
create index lx_case_messages_case_created_idx on public.lx_case_messages(case_id,created_at);
alter table public.lx_case_messages enable row level security;
revoke all on public.lx_case_messages from public,anon,authenticated;
grant select,insert on public.lx_case_messages to authenticated;
grant all on public.lx_case_messages to service_role;
create policy lx_case_messages_read on public.lx_case_messages for select to authenticated using(public.lx_can_access_case(case_id));
create policy lx_case_messages_send on public.lx_case_messages for insert to authenticated with check(sender_id=auth.uid() and public.lx_can_access_case(case_id));

create or replace function public.lx_audit_case_message()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.lx_cases;
begin
 select * into c from public.lx_cases where id=new.case_id;
 insert into public.lx_case_events(case_id,actor_id,action,metadata)
  values(new.case_id,new.sender_id,'Send case message',jsonb_build_object('message_id',new.id));
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details)
  values(new.sender_id,'Send case message','case',new.case_id::text,jsonb_build_object('message_id',new.id));
 insert into public.lx_notifications(user_id,kind,title,body,entity_type,entity_id)
  select distinct target.user_id,'case_message','New case message','A case participant sent a new message for case '||c.case_number||'.','case',new.case_id
  from (
    select c.buyer_user_id as user_id union all select c.seller_user_id union all select c.assigned_lawyer_id
    union all select m.user_id from public.lx_memberships m where m.organization_id=c.legal_firm_id and m.active and m.role in ('firm_admin','reviewer')
  ) target where target.user_id is not null and target.user_id<>new.sender_id;
 return new;
end; $$;
revoke all on function public.lx_audit_case_message() from public,anon,authenticated;
drop trigger if exists lx_case_message_audit on public.lx_case_messages;
create trigger lx_case_message_audit after insert on public.lx_case_messages for each row execute function public.lx_audit_case_message();

do $$ begin
 alter publication supabase_realtime add table public.lx_case_messages;
exception when duplicate_object then null; when undefined_object then null;
end $$;
comment on table public.lx_case_messages is 'Case-scoped participant communication. RLS delegates read/send permissions to lx_can_access_case; contents are not copied to audit logs or notifications.';


-- <<< LEXTRACK source migration 016_case_messages.sql

-- >>> LEXTRACK source migration 017_comprehensive_legal_report_sections.sql
-- Expand the persisted report record to cover the legal due diligence scope
-- supplied by the project owner. This migration does not create legal findings.
create or replace function public.lx_validate_comprehensive_report()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare
 required_fields text[] := array[
 'scope','findings','limitations','document_review_summary',
 'ownership_title_history','seller_authority','survey_findings',
 'location_findings','encroachment_findings','legal_regulatory_review',
 'encumbrances_disputes','final_legal_opinion','identified_risks','recommendations'
];
 field_name text;
begin
 if new.status in ('draft','submitted') then
  if jsonb_typeof(new.content)<>'object' then
   raise exception 'Report content must be a JSON object' using errcode='23514';
  end if;
  foreach field_name in array required_fields loop
   if nullif(trim(new.content->>field_name),'') is null then
    raise exception 'Report section is required: %',field_name using errcode='23514';
   end if;
  end loop;
  if coalesce(jsonb_typeof(new.content->'evidence_document_ids'),'')<>'array' then
   raise exception 'Report evidence references must be an array' using errcode='23514';
  end if;
 end if;
 return new;
end; $$;

revoke all on function public.lx_validate_comprehensive_report() from public,anon,authenticated;
drop trigger if exists lx_validate_comprehensive_report on public.lx_reports;
create trigger lx_validate_comprehensive_report
 before insert or update of content,status on public.lx_reports
 for each row execute function public.lx_validate_comprehensive_report();

comment on function public.lx_validate_comprehensive_report() is
 'Requires complete structured legal due diligence sections on report drafts and submissions. Applicability must be explained in the section; the function does not infer findings or legal outcomes.';

-- <<< LEXTRACK source migration 017_comprehensive_legal_report_sections.sql

-- >>> LEXTRACK source migration 018_financial_policy_management.sql
-- Versioned financial policy. No rates or provider credentials are seeded.
create table public.lx_financial_policy_versions (
 id uuid primary key default gen_random_uuid(),
 version integer not null unique check(version>0),
 status text not null default 'draft' check(status in ('draft','published','archived')),
 effective_at timestamptz,
 policy jsonb not null default '{}'::jsonb check(jsonb_typeof(policy)='object'),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 published_by uuid references auth.users(id),
 published_at timestamptz,
 check((status='draft' and published_by is null and published_at is null) or status<>'draft')
);
create index lx_financial_policy_effective_idx on public.lx_financial_policy_versions(effective_at desc) where status='published';
alter table public.lx_financial_policy_versions enable row level security;
revoke all on public.lx_financial_policy_versions from public,anon,authenticated;
grant select on public.lx_financial_policy_versions to authenticated;
create policy lx_financial_policy_super_read on public.lx_financial_policy_versions
 for select to authenticated using(public.lx_is_super_admin());

create table public.lx_financial_policy_snapshots (
 id uuid primary key default gen_random_uuid(),
 policy_version_id uuid not null references public.lx_financial_policy_versions(id),
 entity_type text not null check(entity_type in ('quote','case','payment','firm_payment','allocation')),
 entity_id uuid not null,
 policy jsonb not null check(jsonb_typeof(policy)='object'),
 created_at timestamptz not null default now(),
 unique(policy_version_id,entity_type,entity_id)
);
alter table public.lx_financial_policy_snapshots enable row level security;
revoke all on public.lx_financial_policy_snapshots from public,anon,authenticated;
grant select on public.lx_financial_policy_snapshots to authenticated;
grant all on public.lx_financial_policy_snapshots to service_role;
create policy lx_financial_policy_snapshot_super_read on public.lx_financial_policy_snapshots
 for select to authenticated using(public.lx_is_super_admin());

alter table public.lx_cases
 add column if not exists financial_policy_version_id uuid references public.lx_financial_policy_versions(id),
 add column if not exists financial_policy_snapshot_id uuid references public.lx_financial_policy_snapshots(id);
alter table public.lx_legal_fee_quotes
 add column if not exists policy_version_id uuid references public.lx_financial_policy_versions(id),
 add column if not exists policy_version integer,
 add column if not exists financial_policy_snapshot_id uuid references public.lx_financial_policy_snapshots(id);
alter table public.lx_payments
 add column if not exists policy_version_id uuid references public.lx_financial_policy_versions(id),
 add column if not exists financial_policy_snapshot_id uuid references public.lx_financial_policy_snapshots(id);
alter table public.lx_firm_payment_records
 add column if not exists policy_version_id uuid references public.lx_financial_policy_versions(id),
 add column if not exists financial_policy_snapshot_id uuid references public.lx_financial_policy_snapshots(id);

create or replace function public.lx_admin_save_financial_policy(p_policy jsonb,p_policy_id uuid default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare result_id uuid; next_version integer;
begin
 if not public.lx_is_super_admin() then raise exception 'Super Admin authorization required' using errcode='42501'; end if;
 if coalesce(jsonb_typeof(p_policy),'')<>'object' then raise exception 'Financial policy must be a JSON object' using errcode='22023'; end if;
 if (p_policy-array['provider','provider_environment','service_fees','taxes','commission','deductions','payout'])<>'{}'::jsonb or not (p_policy ?& array['provider','provider_environment','service_fees','taxes','commission','deductions','payout']) or jsonb_typeof(p_policy->'service_fees')<>'array' or jsonb_typeof(p_policy->'taxes')<>'array' or jsonb_typeof(p_policy->'deductions')<>'array' or jsonb_typeof(p_policy->'commission')<>'object' or jsonb_typeof(p_policy->'payout')<>'object' then raise exception 'Financial policy contains unsupported fields or invalid section types; provider secrets must remain in server-side function secrets' using errcode='23514'; end if;
 if (p_policy->'commission'-array['basis','type','value','platform_share_percent','firm_share_percent'])<>'{}'::jsonb or not ((p_policy->'commission') ?& array['basis','type','value','platform_share_percent','firm_share_percent']) or (p_policy->'payout'-array['schedule','conditions','approval_required'])<>'{}'::jsonb or not ((p_policy->'payout') ?& array['schedule','conditions','approval_required']) then raise exception 'Financial policy section contains unsupported settings' using errcode='23514'; end if;
 if exists(select 1 from jsonb_array_elements(p_policy->'service_fees') x(item) where jsonb_typeof(item)<>'object' or (item-array['code','label','amount'])<>'{}'::jsonb or not (item ?& array['code','label','amount']) or jsonb_typeof(item->'code')<>'string' or jsonb_typeof(item->'label')<>'string' or jsonb_typeof(item->'amount')<>'number') then raise exception 'Service fee draft rows must contain only code, label, and numeric amount' using errcode='23514'; end if;
 if exists(select 1 from jsonb_array_elements(p_policy->'taxes') x(item) where jsonb_typeof(item)<>'object' or (item-array['code','label','rate_percent','service_codes'])<>'{}'::jsonb or not (item ?& array['code','label','rate_percent','service_codes']) or jsonb_typeof(item->'code')<>'string' or jsonb_typeof(item->'label')<>'string' or jsonb_typeof(item->'rate_percent')<>'number' or jsonb_typeof(item->'service_codes')<>'array') then raise exception 'Tax draft rows must contain only supported fields' using errcode='23514'; end if;
 if exists(select 1 from jsonb_array_elements(p_policy->'deductions') x(item) where jsonb_typeof(item)<>'object' or (item-array['code','label','type','value'])<>'{}'::jsonb or not (item ?& array['code','label','type','value']) or jsonb_typeof(item->'code')<>'string' or jsonb_typeof(item->'label')<>'string' or jsonb_typeof(item->'type')<>'string' or jsonb_typeof(item->'value')<>'number') then raise exception 'Deduction draft rows must contain only supported fields' using errcode='23514'; end if;
 if p_policy_id is null then
  select coalesce(max(version),0)+1 into next_version from public.lx_financial_policy_versions;
  insert into public.lx_financial_policy_versions(version,policy,created_by)
   values(next_version,p_policy,auth.uid()) returning id into result_id;
 else
  update public.lx_financial_policy_versions set policy=p_policy
   where id=p_policy_id and status='draft' and created_by=auth.uid() returning id into result_id;
  if result_id is null then raise exception 'Only your own draft financial policy can be edited' using errcode='42501'; end if;
 end if;
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details)
  values(auth.uid(),'Save financial policy draft','financial_policy',result_id::text,jsonb_build_object('version',(select version from public.lx_financial_policy_versions where id=result_id)));
 return result_id;
end; $$;
revoke all on function public.lx_admin_save_financial_policy(jsonb,uuid) from public,anon;
grant execute on function public.lx_admin_save_financial_policy(jsonb,uuid) to authenticated;

create or replace function public.lx_admin_publish_financial_policy(p_policy_id uuid,p_effective_at timestamptz)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare p jsonb; fee jsonb; tax jsonb; item jsonb; amount numeric; total_share numeric;
begin
 if not public.lx_is_super_admin() then raise exception 'Super Admin authorization required' using errcode='42501'; end if;
 if p_effective_at is null then raise exception 'An effective date is required' using errcode='22023'; end if;
 select policy into p from public.lx_financial_policy_versions where id=p_policy_id and status='draft' for update;
 if not found then raise exception 'Only a draft financial policy can be published' using errcode='23514'; end if;
 if (p - array['provider','provider_environment','service_fees','taxes','commission','deductions','payout'])<>'{}'::jsonb
    or not (p ?& array['provider','provider_environment','service_fees','taxes','commission','deductions','payout']) then
  raise exception 'Financial policy fields are incomplete or contain unsupported configuration' using errcode='23514'; end if;
 if coalesce(p->>'provider','') not in ('unconfigured','paystack','flutterwave','manual') then raise exception 'Select a supported payment provider or leave it unconfigured' using errcode='23514'; end if;
 if coalesce(p->>'provider_environment','') not in ('unconfigured','test','live') or (p->>'provider'='unconfigured' and p->>'provider_environment'<>'unconfigured') or (p->>'provider'<>'unconfigured' and p->>'provider_environment'='unconfigured') then raise exception 'Provider environment must match the selected gateway' using errcode='23514'; end if;
 if jsonb_typeof(p->'service_fees')<>'array' or jsonb_array_length(p->'service_fees')=0 then raise exception 'Configure at least one legal service fee' using errcode='23514'; end if;
 if jsonb_typeof(p->'taxes')<>'array' or jsonb_typeof(p->'deductions')<>'array' then raise exception 'Taxes and deductions must be configured as arrays' using errcode='23514'; end if;
 if jsonb_typeof(p->'commission')<>'object' or (p->'commission' - array['basis','type','value','platform_share_percent','firm_share_percent'])<>'{}'::jsonb
   or not ((p->'commission') ?& array['basis','type','value','platform_share_percent','firm_share_percent']) then raise exception 'Commission settings are incomplete' using errcode='23514'; end if;
 if coalesce(p#>>'{commission,basis}','') not in ('gross_quote','gross_paid','net_of_tax') or coalesce(p#>>'{commission,type}','') not in ('percentage','fixed') then raise exception 'Commission basis or type is invalid' using errcode='23514'; end if;
 if coalesce(p#>>'{payout,schedule}','') not in ('manual','weekly','biweekly','monthly') or coalesce(p#>>'{payout,conditions}','')='' or jsonb_typeof(p#>'{payout,approval_required}')<>'boolean' then raise exception 'Payout schedule, conditions, and approval requirement are required' using errcode='23514'; end if;
 if exists(select 1 from jsonb_array_elements(p->'service_fees') t(item) where jsonb_typeof(item)<>'object' or (item-array['code','label','amount'])<>'{}'::jsonb or not (item ?& array['code','label','amount']) or nullif(trim(item->>'code'),'') is null or nullif(trim(item->>'label'),'') is null or coalesce(item->>'amount','') !~ '^[0-9]+(\.[0-9]{1,2})?$' or (item->>'amount')::numeric<=0) then raise exception 'Each service fee requires a code, label, and positive configured amount' using errcode='23514'; end if;
 if exists(select 1 from jsonb_array_elements(p->'service_fees') with ordinality a(item,ord) join jsonb_array_elements(p->'service_fees') with ordinality b(item,ord) on a.ord<b.ord and a.item->>'code'=b.item->>'code') then raise exception 'Service fee codes must be unique' using errcode='23514'; end if;
 for tax in select value from jsonb_array_elements(p->'taxes') loop
  if jsonb_typeof(tax)<>'object' or (tax-array['code','label','rate_percent','service_codes'])<>'{}'::jsonb or not (tax ?& array['code','label','rate_percent','service_codes']) or nullif(trim(tax->>'code'),'') is null or nullif(trim(tax->>'label'),'') is null or coalesce(tax->>'rate_percent','') !~ '^[0-9]+(\.[0-9]{1,4})?$' or (tax->>'rate_percent')::numeric>100 or jsonb_typeof(tax->'service_codes')<>'array' then raise exception 'Each tax requires a code, label, rate, and service-code scope' using errcode='23514'; end if;
  if exists(select 1 from jsonb_array_elements_text(tax->'service_codes') scoped(code) where not exists(select 1 from jsonb_array_elements(p->'service_fees') configured(fee) where configured.fee->>'code'=scoped.code)) then raise exception 'Tax scope contains an unconfigured service code' using errcode='23514'; end if;
 end loop;
 if exists(select 1 from jsonb_array_elements(p->'taxes') with ordinality a(item,ord) join jsonb_array_elements(p->'taxes') with ordinality b(item,ord) on a.ord<b.ord and a.item->>'code'=b.item->>'code') then raise exception 'Tax codes must be unique' using errcode='23514'; end if;
 if coalesce(p#>>'{commission,value}','') !~ '^[0-9]+(\.[0-9]{1,4})?$' or (p#>>'{commission,value}')::numeric<0 then raise exception 'Commission value must be a non-negative number' using errcode='23514'; end if;
 if p#>>'{commission,type}'='percentage' and (p#>>'{commission,value}')::numeric>100 then raise exception 'Percentage commission cannot exceed 100' using errcode='23514'; end if;
 if coalesce(p#>>'{commission,platform_share_percent}','') !~ '^[0-9]+(\.[0-9]{1,4})?$' or coalesce(p#>>'{commission,firm_share_percent}','') !~ '^[0-9]+(\.[0-9]{1,4})?$' then raise exception 'Commission shares must be numeric percentages' using errcode='23514'; end if;
 total_share:=(p#>>'{commission,platform_share_percent}')::numeric+(p#>>'{commission,firm_share_percent}')::numeric;
 if (p#>>'{commission,platform_share_percent}')::numeric>100 or (p#>>'{commission,firm_share_percent}')::numeric>100 or total_share<>100 then raise exception 'Platform and firm commission shares must total exactly 100 percent' using errcode='23514'; end if;
 for item in select value from jsonb_array_elements(p->'deductions') loop
  if jsonb_typeof(item)<>'object' or (item-array['code','label','type','value'])<>'{}'::jsonb or not (item ?& array['code','label','type','value']) or nullif(trim(item->>'code'),'') is null or nullif(trim(item->>'label'),'') is null or item->>'type' not in ('percentage','fixed') or coalesce(item->>'value','') !~ '^[0-9]+(\.[0-9]{1,4})?$' or (item->>'value')::numeric<0 or (item->>'type'='percentage' and (item->>'value')::numeric>100) then raise exception 'Deductions require a code, label, type, and valid non-negative amount' using errcode='23514'; end if;
 end loop;
 if exists(select 1 from jsonb_array_elements(p->'deductions') with ordinality a(item,ord) join jsonb_array_elements(p->'deductions') with ordinality b(item,ord) on a.ord<b.ord and a.item->>'code'=b.item->>'code') then raise exception 'Deduction codes must be unique' using errcode='23514'; end if;
 if jsonb_typeof(p->'payout')<>'object' or (p->'payout' - array['schedule','conditions','approval_required'])<>'{}'::jsonb then raise exception 'Payout settings contain unsupported fields' using errcode='23514'; end if;
 update public.lx_financial_policy_versions set status='published',effective_at=p_effective_at,published_by=auth.uid(),published_at=now() where id=p_policy_id;
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details)
  values(auth.uid(),'Publish financial policy','financial_policy',p_policy_id::text,jsonb_build_object('version',(select version from public.lx_financial_policy_versions where id=p_policy_id),'effective_at',p_effective_at,'provider',p->>'provider'));
end; $$;
revoke all on function public.lx_admin_publish_financial_policy(uuid,timestamptz) from public,anon;
grant execute on function public.lx_admin_publish_financial_policy(uuid,timestamptz) to authenticated;

create or replace function public.lx_get_case_quote_catalog(p_case uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare p record;
begin
 if auth.uid() is null or not public.lx_can_access_case(p_case) then raise exception 'Case access required' using errcode='42501'; end if;
 select id,version,policy into p from public.lx_financial_policy_versions where status='published' and effective_at<=now() order by effective_at desc,version desc limit 1;
 if not found then return jsonb_build_object('configured',false,'fees','[]'::jsonb,'taxes','[]'::jsonb); end if;
 return jsonb_build_object('configured',true,'policy_version_id',p.id,'version',p.version,'fees',p.policy->'service_fees','taxes',p.policy->'taxes');
end; $$;
revoke all on function public.lx_get_case_quote_catalog(uuid) from public,anon;
grant execute on function public.lx_get_case_quote_catalog(uuid) to authenticated;

create or replace function public.lx_create_fee_quote(p_case uuid,p_items jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.lx_cases; policy_row public.lx_financial_policy_versions; quote_id uuid; next_version integer; total numeric(14,2):=0; line numeric(14,2); tax_amount numeric(14,2); code text; quantity numeric; fee jsonb; tax jsonb; output_items jsonb:='[]'::jsonb; calculated jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 select * into c from public.lx_cases where id=p_case for update;
 if not found then raise exception 'Case not found' using errcode='P0002'; end if;
 if not exists(select 1 from public.lx_memberships m join public.lx_firms f on f.organization_id=m.organization_id where m.organization_id=c.legal_firm_id and m.user_id=auth.uid() and m.active and m.role in ('firm_admin','reviewer') and f.application_status='approved' and (f.approval_expires_at is null or f.approval_expires_at>=current_date)) then
  raise exception 'Only an authorized firm administrator or reviewer may quote this case' using errcode='42501'; end if;
 select * into policy_row from public.lx_financial_policy_versions where status='published' and effective_at<=now() order by effective_at desc,version desc limit 1;
 if not found then raise exception 'No effective financial policy is configured' using errcode='23514'; end if;
 if coalesce(jsonb_typeof(p_items),'')<>'array' or jsonb_array_length(p_items)=0 then raise exception 'Select at least one configured service' using errcode='23514'; end if;
 for calculated in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(calculated)<>'object' or (calculated-array['service_code','quantity'])<>'{}'::jsonb or not (calculated ?& array['service_code','quantity']) or coalesce(calculated->>'service_code','')='' or coalesce(calculated->>'quantity','') !~ '^[0-9]+(\.[0-9]{1,3})?$' then raise exception 'Quote items must use configured service codes and quantities' using errcode='23514'; end if;
  code:=calculated->>'service_code';quantity:=(calculated->>'quantity')::numeric;
  if quantity<=0 or quantity>1000 then raise exception 'Service quantity is outside the allowed range' using errcode='23514'; end if;
  select value into fee from jsonb_array_elements(policy_row.policy->'service_fees') where value->>'code'=code;
  if fee is null then raise exception 'The requested service is not in the effective financial policy' using errcode='23514'; end if;
  line:=round((fee->>'amount')::numeric*quantity,2);total:=total+line;
  output_items:=output_items||jsonb_build_array(jsonb_build_object('kind','service','service_code',code,'description',fee->>'label','quantity',quantity,'unit_amount',(fee->>'amount')::numeric,'amount',line));
  for tax in select value from jsonb_array_elements(policy_row.policy->'taxes') loop
   if jsonb_array_length(tax->'service_codes')=0 or (tax->'service_codes') ? code then
    tax_amount:=round(line*(tax->>'rate_percent')::numeric/100,2);
    if tax_amount>0 then
     output_items:=output_items||jsonb_build_array(jsonb_build_object('kind','tax','tax_code',tax->>'code','description',tax->>'label','service_code',code,'rate_percent',(tax->>'rate_percent')::numeric,'amount',tax_amount));
     total:=total+tax_amount;
    end if;
   end if;
  end loop;
 end loop;
 if total<=0 then raise exception 'Configured quotation total must be positive' using errcode='23514'; end if;
 if exists(select 1 from public.lx_legal_fee_quotes where case_id=p_case and status='accepted') then raise exception 'An accepted quotation cannot be revised' using errcode='23514'; end if;
 update public.lx_legal_fee_quotes set status='superseded' where case_id=p_case and status='offered';
 select coalesce(max(version),0)+1 into next_version from public.lx_legal_fee_quotes where case_id=p_case;
 insert into public.lx_legal_fee_quotes(case_id,version,items,total_amount,status,created_by,policy_version_id,policy_version)
  values(p_case,next_version,output_items,total,'offered',auth.uid(),policy_row.id,policy_row.version) returning id into quote_id;
 insert into public.lx_financial_policy_snapshots(policy_version_id,entity_type,entity_id,policy)
  values(policy_row.id,'quote',quote_id,policy_row.policy);
 update public.lx_legal_fee_quotes set financial_policy_snapshot_id=(select id from public.lx_financial_policy_snapshots where policy_version_id=policy_row.id and entity_type='quote' and entity_id=quote_id) where id=quote_id;
 update public.lx_cases set quotation_amount=total where id=p_case;
 insert into public.lx_case_events(case_id,actor_id,action,metadata) values(p_case,auth.uid(),'Issue itemized legal fee quotation',jsonb_build_object('quote_id',quote_id,'version',next_version,'policy_version',policy_row.version,'total_amount',total,'currency','NGN'));
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details) values(auth.uid(),'Issue legal fee quotation','case',p_case::text,jsonb_build_object('quote_id',quote_id,'version',next_version,'policy_version',policy_row.version,'total_amount',total));
 if c.buyer_user_id is not null then insert into public.lx_notifications(user_id,kind,title,body,entity_type,entity_id) values(c.buyer_user_id,'fee_quote','Legal service quotation available','An itemized legal service quotation is available for case '||c.case_number||'.','case',p_case); end if;
 return quote_id;
end; $$;
revoke all on function public.lx_create_fee_quote(uuid,jsonb) from public,anon;
grant execute on function public.lx_create_fee_quote(uuid,jsonb) to authenticated;

create or replace function public.lx_respond_to_fee_quote(p_quote uuid,p_accept boolean,p_reason text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare q public.lx_legal_fee_quotes; c public.lx_cases;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_accept is null then raise exception 'Acceptance decision is required' using errcode='22023'; end if;
 select * into q from public.lx_legal_fee_quotes where id=p_quote for update;
 if not found then raise exception 'Quotation not found' using errcode='P0002'; end if;
 select * into c from public.lx_cases where id=q.case_id for update;
 if c.buyer_user_id is distinct from auth.uid() then raise exception 'Only the case buyer may respond to this quotation' using errcode='42501'; end if;
 if q.status<>'offered' or q.version<>(select max(version) from public.lx_legal_fee_quotes where case_id=q.case_id) then raise exception 'This quotation is no longer current' using errcode='23514'; end if;
 if not p_accept and length(trim(coalesce(p_reason,'')))<3 then raise exception 'Provide a reason when declining a quotation' using errcode='23514'; end if;
 update public.lx_legal_fee_quotes set status=case when p_accept then 'accepted' else 'rejected' end,responded_by=auth.uid(),responded_at=now(),response_reason=case when p_accept then null else trim(p_reason) end where id=p_quote;
 if p_accept then update public.lx_cases set financial_policy_version_id=q.policy_version_id,financial_policy_snapshot_id=q.financial_policy_snapshot_id where id=q.case_id; end if;
 insert into public.lx_case_events(case_id,actor_id,action,metadata) values(q.case_id,auth.uid(),case when p_accept then 'Accept legal fee quotation' else 'Decline legal fee quotation' end,jsonb_build_object('quote_id',p_quote,'version',q.version,'financial_policy_version',q.policy_version,'reason',case when p_accept then null else trim(p_reason) end));
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,reason,details) values(auth.uid(),case when p_accept then 'Accept legal fee quotation' else 'Decline legal fee quotation' end,'case',q.case_id::text,nullif(trim(p_reason),''),jsonb_build_object('quote_id',p_quote,'version',q.version,'amount',q.total_amount,'financial_policy_version',q.policy_version));
 insert into public.lx_notifications(user_id,kind,title,body,entity_type,entity_id)
  select m.user_id,'fee_quote_response','Buyer responded to quotation',case when p_accept then 'The buyer accepted the quotation for case ' else 'The buyer declined the quotation for case ' end||c.case_number,'case',q.case_id
  from public.lx_memberships m where m.organization_id=c.legal_firm_id and m.active and m.role in ('firm_admin','reviewer');
 -- Acceptance records the applicable policy snapshot but never creates a payment.
end; $$;
revoke all on function public.lx_respond_to_fee_quote(uuid,boolean,text) from public,anon;
grant execute on function public.lx_respond_to_fee_quote(uuid,boolean,text) to authenticated;

 comment on table public.lx_financial_policy_versions is 'Super Admin managed, immutable after publication financial policy versions. Provider secrets belong in server-side function secrets, never in this table.';
comment on table public.lx_financial_policy_snapshots is 'Full financial policy snapshots are readable only to Super Admin and trusted server functions; case participants receive only quote line items and policy version references.';

-- <<< LEXTRACK source migration 018_financial_policy_management.sql

-- >>> LEXTRACK source migration 019_legal_paystack_payments.sql
-- Legal service payments are separate from Affil Homes AI subscription billing.
-- All amounts and payment state are reserved/finalized through service-only RPCs.
alter table public.lx_payments
 add column if not exists quote_id uuid references public.lx_legal_fee_quotes(id),
 add column if not exists financial_policy_version_id uuid references public.lx_financial_policy_versions(id),
 add column if not exists financial_policy_snapshot_id uuid references public.lx_financial_policy_snapshots(id),
 add column if not exists idempotency_key text,
 add column if not exists provider_event_id text,
 add column if not exists authorization_url text,
 add column if not exists checkout_initialization_lease_until timestamptz;
create unique index lx_payments_idempotency_key_uq on public.lx_payments(idempotency_key) where idempotency_key is not null;
create unique index lx_payments_provider_event_id_uq on public.lx_payments(provider_event_id) where provider_event_id is not null;
create unique index lx_payments_one_pending_per_quote_uq on public.lx_payments(quote_id) where quote_id is not null and status='pending';
create index lx_payments_quote_idx on public.lx_payments(quote_id,created_at desc);

create or replace function public.lx_reserve_legal_payment(
 p_quote uuid,p_payer uuid,p_reference text,p_idempotency_key text
) returns table(payment_id uuid,case_id uuid,payer_id uuid,amount numeric,currency text,status text,provider_reference text,quote_id uuid,authorization_url text)
language plpgsql security definer set search_path=public,pg_temp as $$
declare q public.lx_legal_fee_quotes; c public.lx_cases; pol public.lx_financial_policy_versions; existing public.lx_payments;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Service authorization required' using errcode='42501'; end if;
 if p_quote is null or p_payer is null or coalesce(p_reference,'') !~ '^lxlegal_[0-9a-f-]{36}$' or coalesce(p_idempotency_key,'') !~ '^[0-9a-f-]{36}$' then raise exception 'Invalid payment reservation request' using errcode='22023'; end if;
 select * into q from public.lx_legal_fee_quotes where id=p_quote for update;
 if not found then raise exception 'Accepted quotation not found' using errcode='P0002'; end if;
 select * into c from public.lx_cases where id=q.case_id for update;
 if q.status<>'accepted' or c.buyer_user_id is distinct from p_payer then raise exception 'Payment requires this buyer''s accepted quotation' using errcode='42501'; end if;
 select * into pol from public.lx_financial_policy_versions where id=q.policy_version_id and status='published' and effective_at<=q.responded_at;
 if not found or pol.policy->>'provider'<>'paystack' or pol.policy->>'provider_environment'<>'test' then raise exception 'Only an effective Paystack Test Mode policy may create legal payment attempts' using errcode='23514'; end if;
 select * into existing from public.lx_payments where idempotency_key=p_idempotency_key or (quote_id=p_quote and status='pending') order by created_at desc limit 1;
 if found then
  if existing.payer_id<>p_payer or existing.quote_id<>p_quote then raise exception 'Idempotency key is already bound to another payment' using errcode='23505'; end if;
  return query select existing.id,existing.case_id,existing.payer_id,existing.amount,existing.currency,existing.status,existing.provider_reference,existing.quote_id,existing.authorization_url; return;
 end if;
 if exists(select 1 from public.lx_payments where quote_id=p_quote and status='succeeded' and verified_at is not null) then raise exception 'Accepted quotation is already paid' using errcode='23505'; end if;
 insert into public.lx_payments as payment(case_id,payer_id,amount,currency,status,provider,provider_reference,quote_id,financial_policy_version_id,financial_policy_snapshot_id,idempotency_key)
 values(q.case_id,p_payer,q.total_amount,q.currency,'pending','paystack',p_reference,q.id,q.policy_version_id,q.financial_policy_snapshot_id,p_idempotency_key)
 returning payment.id,payment.case_id,payment.payer_id,payment.amount,payment.currency,payment.status,payment.provider_reference,payment.quote_id,payment.authorization_url
 into payment_id,case_id,payer_id,amount,currency,status,provider_reference,quote_id,authorization_url;
 update public.lx_cases set payment_status='pending' where id=q.case_id and payment_status not in ('paid','refunded');
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details) values(p_payer,'Initialize legal service payment','case',q.case_id::text,jsonb_build_object('payment_id',payment_id,'quote_id',q.id,'amount',q.total_amount,'currency',q.currency,'provider','paystack','policy_version',pol.version));
 insert into public.lx_case_events(case_id,actor_id,action,metadata) values(q.case_id,p_payer,'Initialize legal service payment',jsonb_build_object('payment_id',payment_id,'quote_id',q.id,'amount',q.total_amount,'currency',q.currency));
 return next;
end; $$;
revoke all on function public.lx_reserve_legal_payment(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.lx_reserve_legal_payment(uuid,uuid,text,text) to service_role;

create or replace function public.lx_store_paystack_checkout(p_reference text,p_authorization_url text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Service authorization required' using errcode='42501'; end if;
 if p_authorization_url !~ '^https://checkout\.paystack\.com/[A-Za-z0-9]+' then raise exception 'Invalid Paystack checkout URL' using errcode='22023'; end if;
 update public.lx_payments set authorization_url=p_authorization_url,checkout_initialization_lease_until=null where provider='paystack' and provider_reference=p_reference and status='pending';
 if not found then raise exception 'Pending legal payment not found' using errcode='P0002'; end if;
end; $$;
revoke all on function public.lx_store_paystack_checkout(text,text) from public,anon,authenticated;
grant execute on function public.lx_store_paystack_checkout(text,text) to service_role;

create or replace function public.lx_claim_paystack_checkout_initialization(p_reference text)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare claimed boolean:=false;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Service authorization required' using errcode='42501'; end if;
 update public.lx_payments
    set checkout_initialization_lease_until=now()+interval '1 minute'
  where provider='paystack' and provider_reference=p_reference and status='pending'
    and authorization_url is null
    and (checkout_initialization_lease_until is null or checkout_initialization_lease_until<now())
 returning true into claimed;
 return coalesce(claimed,false);
end; $$;
revoke all on function public.lx_claim_paystack_checkout_initialization(text) from public,anon,authenticated;
grant execute on function public.lx_claim_paystack_checkout_initialization(text) to service_role;

create or replace function public.lx_release_paystack_checkout_initialization(p_reference text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Service authorization required' using errcode='42501'; end if;
 update public.lx_payments set checkout_initialization_lease_until=null
  where provider='paystack' and provider_reference=p_reference and status='pending' and authorization_url is null;
end; $$;
revoke all on function public.lx_release_paystack_checkout_initialization(text) from public,anon,authenticated;
grant execute on function public.lx_release_paystack_checkout_initialization(text) to service_role;

create or replace function public.lx_get_legal_payment_for_verification(p_reference text)
returns table(payment_id uuid,case_id uuid,payer_id uuid,payer_email text,amount numeric,currency text,status text,quote_id uuid,provider_reference text)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Service authorization required' using errcode='42501'; end if;
 return query select p.id,p.case_id,p.payer_id,u.email,p.amount,p.currency,p.status,p.quote_id,p.provider_reference
 from public.lx_payments p join auth.users u on u.id=p.payer_id
 where p.provider='paystack' and p.provider_reference=p_reference;
end; $$;
revoke all on function public.lx_get_legal_payment_for_verification(text) from public,anon,authenticated;
grant execute on function public.lx_get_legal_payment_for_verification(text) to service_role;

create or replace function public.lx_finalize_legal_payment(
 p_reference text,p_verified_status text,p_amount numeric,p_currency text,p_customer_email text,p_event_id text default null
) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare p public.lx_payments; q public.lx_legal_fee_quotes; c public.lx_cases; result_id uuid;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Service authorization required' using errcode='42501'; end if;
 if p_verified_status not in ('success','failed') or p_amount is null or p_amount<=0 or p_currency<>'NGN' then raise exception 'Invalid verified Paystack transaction' using errcode='22023'; end if;
 if p_event_id is not null and exists(select 1 from public.lx_payments where provider_event_id=p_event_id) then
  select id into result_id from public.lx_payments where provider_event_id=p_event_id; return result_id;
 end if;
 select * into p from public.lx_payments where provider='paystack' and provider_reference=p_reference for update;
 if not found then raise exception 'Legal payment reference not found' using errcode='P0002'; end if;
 select * into q from public.lx_legal_fee_quotes where id=p.quote_id;
 select * into c from public.lx_cases where id=p.case_id for update;
 if p.payer_id is distinct from c.buyer_user_id or q.case_id is distinct from p.case_id or q.status<>'accepted' then raise exception 'Payment no longer matches the accepted buyer quotation' using errcode='23514'; end if;
 if round(p.amount*100)::bigint<>p_amount::bigint or p.currency<>p_currency then raise exception 'Verified Paystack amount or currency differs from the reserved quote amount' using errcode='23514'; end if;
 if lower(coalesce(p_customer_email,''))<>lower(coalesce((select email from auth.users where id=p.payer_id),'')) then raise exception 'Verified Paystack customer does not match the legal case buyer' using errcode='23514'; end if;
 if p.status='succeeded' and p.verified_at is not null then return p.id; end if;
 update public.lx_payments set status=case when p_verified_status='success' then 'succeeded' else 'failed' end,verified_at=case when p_verified_status='success' then now() else null end,provider_event_id=coalesce(p_event_id,provider_event_id) where id=p.id;
 if p_verified_status='success' then
  update public.lx_cases set payment_status='paid' where id=p.case_id;
  insert into public.lx_case_events(case_id,actor_id,action,metadata) values(p.case_id,p.payer_id,'Verify legal service payment',jsonb_build_object('payment_id',p.id,'quote_id',p.quote_id,'amount',p.amount,'currency',p.currency,'provider','paystack','policy_version',p.financial_policy_version_id));
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details) values(p.payer_id,'Verify legal service payment','case',p.case_id::text,jsonb_build_object('payment_id',p.id,'quote_id',p.quote_id,'amount',p.amount,'currency',p.currency,'provider','paystack'));
  insert into public.lx_notifications(user_id,kind,title,body,entity_type,entity_id) values(p.payer_id,'legal_payment','Legal service payment verified','Your legal service payment was verified for case '||c.case_number||'.','case',p.case_id);
  insert into public.lx_notifications(user_id,kind,title,body,entity_type,entity_id)
   select distinct m.user_id,'legal_payment','Legal service payment received','A legal service payment was verified for case '||c.case_number||'.','case',p.case_id from public.lx_memberships m where m.organization_id=c.legal_firm_id and m.active and m.role in ('firm_admin','reviewer');
 else
  insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details) values(p.payer_id,'Legal service payment failed verification','case',p.case_id::text,jsonb_build_object('payment_id',p.id,'quote_id',p.quote_id,'provider','paystack'));
 end if;
 return p.id;
end; $$;
revoke all on function public.lx_finalize_legal_payment(text,text,numeric,text,text,text) from public,anon,authenticated;
grant execute on function public.lx_finalize_legal_payment(text,text,numeric,text,text,text) to service_role;

comment on column public.lx_payments.quote_id is 'Accepted legal fee quote paid by this attempt; unrelated to Affil Homes AI subscriptions.';
comment on function public.lx_reserve_legal_payment(uuid,uuid,text,text) is 'Reserves one idempotent Paystack Test Mode attempt for the authenticated buyer and exact accepted legal quote.';
comment on function public.lx_finalize_legal_payment(text,text,numeric,text,text,text) is 'Service-only finalization after independent Paystack signature and transaction verification.';
-- <<< LEXTRACK source migration 019_legal_paystack_payments.sql

-- >>> LEXTRACK source migration 020_affil_identity_session_exchange.sql
-- Short-lived one-time handoffs for an Affil-issued, server-verified identity.
alter table public.lx_marketplace_integration_audit
 drop constraint if exists lx_marketplace_integration_audit_action_check;
alter table public.lx_marketplace_integration_audit
 add constraint lx_marketplace_integration_audit_action_check
 check(action in ('link_started','link_completed','link_assertion_issued','context_requested','context_received','context_failed','clearance_response_issued','session_exchanged'));

create table public.lx_affil_session_assertions (
 assertion_id uuid primary key,
 nonce_id uuid not null unique,
 affil_user_id uuid not null,
 accepted_at timestamptz not null default now()
);
alter table public.lx_affil_session_assertions enable row level security;
revoke all on public.lx_affil_session_assertions from public,anon,authenticated;
grant all on public.lx_affil_session_assertions to service_role;

create table public.lx_affil_magic_handoffs (
 code_hash text primary key check(code_hash ~ '^[0-9a-f]{64}$'),
 user_id uuid not null references auth.users(id) on delete cascade,
 token_hash text not null,
 expires_at timestamptz not null,
 consumed_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.lx_affil_magic_handoffs enable row level security;
revoke all on public.lx_affil_magic_handoffs from public,anon,authenticated;
grant all on public.lx_affil_magic_handoffs to service_role;

create or replace function public.lx_redeem_affil_magic_handoff(p_code_hash text)
returns table(user_id uuid,token_hash text)
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Service authorization required' using errcode='42501'; end if;
 return query update public.lx_affil_magic_handoffs h set consumed_at=now()
  where h.code_hash=p_code_hash and h.consumed_at is null and h.expires_at>now()
  returning h.user_id,h.token_hash;
end; $$;
revoke all on function public.lx_redeem_affil_magic_handoff(text) from public,anon,authenticated;
grant execute on function public.lx_redeem_affil_magic_handoff(text) to service_role;

comment on table public.lx_affil_session_assertions is 'Replay registry for Affil Homes signed identity assertions accepted server-to-server.';
comment on table public.lx_affil_magic_handoffs is 'Hash-keyed one-time, short-lived handoff to an Auth Admin generated LEXTRACK magic-link token; no raw handoff code is stored.';

-- <<< LEXTRACK source migration 020_affil_identity_session_exchange.sql

-- >>> LEXTRACK source migration 021_affil_legal_request_intake.sql
-- Idempotent legal-request intake from an Affil-signed, server-verified source.
alter table public.lx_marketplace_integration_audit
 drop constraint if exists lx_marketplace_integration_audit_action_check;
alter table public.lx_marketplace_integration_audit
 add constraint lx_marketplace_integration_audit_action_check
 check(action in ('link_started','link_completed','link_assertion_issued','context_requested','context_received','context_failed','clearance_response_issued','session_exchanged','legal_request_created'));

comment on table public.lx_affil_identity_links is
 'LEXTRACK-side identity mapping mirror. Active rows bind an Affil subject to a LEXTRACK buyer/seller after a signed session exchange or confirmed Affil challenge. Affil remains canonical for link ownership; this mirror authorizes only scoped LEXTRACK workflows.';

-- The source RPC is intentionally omitted here. The single shared-UUID version below is installed after canonical marketplace FKs.

-- <<< LEXTRACK source migration 021_affil_legal_request_intake.sql





-- Shared-project architecture realignment. Affil profiles remain canonical for
-- buyer/seller identity. lx_profiles contains LEXTRACK authorization only.
create or replace function public.lx_handle_new_user() returns trigger
language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare canonical public.profiles;
begin
  select * into canonical from public.profiles where id=new.id;
  if not found then return new; end if;
  if canonical.active_role not in ('viewer'::public.user_role, 'agent'::public.user_role, 'company'::public.user_role) then return new; end if;
  insert into public.lx_profiles(id,display_name,account_type,account_status)
  values(canonical.id,coalesce(nullif(btrim(canonical.name),''),'Affil Homes user'),
    case when canonical.active_role='viewer'::public.user_role then 'buyer' else 'seller' end,'active')
  on conflict(id) do update set display_name=excluded.display_name,
    account_type=case when public.lx_profiles.account_type in ('buyer','seller') then excluded.account_type else public.lx_profiles.account_type end,
    updated_at=now();
  return new;
end; $$;

create or replace function public.lx_sync_affil_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_account_type text;
begin
  v_account_type := case
    when new.active_role = 'viewer'::public.user_role then 'buyer'
    when new.active_role in ('agent'::public.user_role, 'company'::public.user_role) then 'seller'
    else null end;
  if v_account_type is null then return new; end if;
  insert into public.lx_profiles(id, display_name, account_type, account_status)
  values (new.id, coalesce(nullif(btrim(new.name), ''), 'Affil Homes user'), v_account_type, 'active')
  on conflict (id) do update set
    display_name = excluded.display_name,
    account_type = case when public.lx_profiles.account_type in ('buyer','seller') then excluded.account_type else public.lx_profiles.account_type end,
    updated_at = now();
  return new;
end;
$$;
revoke all on function public.lx_sync_affil_profile() from public, anon, authenticated;
create trigger lx_shared_profile_sync
after insert or update of active_role, name on public.profiles
for each row execute function public.lx_sync_affil_profile();

insert into public.lx_profiles(id, display_name, account_type, account_status)
select p.id, coalesce(nullif(btrim(p.name), ''), 'Affil Homes user'),
       case when p.active_role = 'viewer'::public.user_role then 'buyer' else 'seller' end, 'active'
from public.profiles p
where p.active_role in ('viewer'::public.user_role, 'agent'::public.user_role, 'company'::public.user_role)
on conflict (id) do update set
  display_name = excluded.display_name,
  account_type = case when public.lx_profiles.account_type in ('buyer','seller') then excluded.account_type else public.lx_profiles.account_type end,
  updated_at = now();

-- Legacy manual/property-catalog intake is retained for data safety but disabled.
revoke all on function public.lx_create_legal_request(text,text,text,text,text,text,text,jsonb,date) from public, anon, authenticated;
revoke all on public.lx_properties from public, anon, authenticated, service_role;
comment on table public.lx_properties is 'Deprecated legacy standalone property catalog; shared LEXTRACK intake uses Affil public.properties and does not read or write this table.';

-- Enforce relationships to Affil's existing transaction, inquiry and property rows.
alter table public.transactions add constraint transactions_lextrack_context_unique unique (id, listing_id, inquiry_id);
alter table public.inquiries add constraint inquiries_lextrack_context_unique unique (id, listing_id, viewer_id);
alter table public.lx_cases
  add column affil_transaction_id uuid references public.transactions(id) on delete restrict,
  add column affil_property_id uuid references public.properties(id) on delete restrict,
  add column affil_inquiry_id uuid references public.inquiries(id) on delete restrict,
  add constraint lx_cases_marketplace_context_all_or_none check (
    (affil_transaction_id is null and affil_property_id is null and affil_inquiry_id is null)
    or (affil_transaction_id is not null and affil_property_id is not null and affil_inquiry_id is not null)),
  add constraint lx_cases_transaction_context_fk foreign key
    (affil_transaction_id, affil_property_id, affil_inquiry_id)
    references public.transactions(id, listing_id, inquiry_id) on delete restrict,
  add constraint lx_cases_inquiry_buyer_context_fk foreign key
    (affil_inquiry_id, affil_property_id, buyer_user_id)
    references public.inquiries(id, listing_id, viewer_id) on delete restrict;
create unique index lx_cases_affil_transaction_unique on public.lx_cases(affil_transaction_id) where affil_transaction_id is not null;
alter table public.lx_affil_case_contexts
  add constraint lx_affil_case_transaction_context_fk foreign key
    (affil_transaction_id, affil_property_id, affil_enquiry_id)
    references public.transactions(id, listing_id, inquiry_id) on delete restrict,
  add constraint lx_affil_case_buyer_profile_fk foreign key (affil_buyer_user_id)
    references public.profiles(id) on delete restrict;
alter table public.lextrack_clearance_verifications
  add constraint lextrack_clearance_case_fk foreign key (case_id) references public.lx_cases(id) on delete restrict NOT VALID;

comment on table public.lx_profiles is 'LEXTRACK authorization overlay keyed to Affil Homes Auth/profile identity; not a separate buyer/seller account source.';
comment on column public.lx_cases.affil_transaction_id is 'Authoritative Affil transaction FK, populated only from a validated existing marketplace transaction.';
comment on column public.lx_cases.affil_property_id is 'Authoritative Affil property FK, populated only from a validated existing marketplace property.';
comment on column public.lx_cases.affil_inquiry_id is 'Authoritative Affil inquiry FK, populated only from a validated existing marketplace inquiry.';

-- Shared identity request RPC: buyer UUID is the Affil Auth UUID; no account-link mapping is consulted.
create or replace function public.lx_create_affil_legal_request(
 p_affil_user uuid,p_assertion_id uuid,p_transaction uuid,p_property uuid,p_enquiry uuid,
 p_state_code text,p_context jsonb,p_context_consent boolean
) returns table(case_id uuid,created boolean)
language plpgsql security definer set search_path=public,pg_temp as $$
declare buyer uuid;firm uuid;existing public.lx_cases;new_case uuid;case_ref text;buyer_name text;fetched timestamptz;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Service authorization required' using errcode='42501'; end if;
 if p_affil_user is null or p_assertion_id is null or p_transaction is null or p_property is null or p_enquiry is null
   or p_state_code not in ('AB','AD','AK','AN','BA','BY','BE','BO','CR','DE','EB','ED','EK','EN','FC','GO','IM','JI','KD','KN','KT','KE','KO','KW','LA','NA','NI','OG','ON','OS','OY','PL','RI','SO','TA','YO','ZA')
   or jsonb_typeof(p_context)<>'object' or p_context_consent is distinct from true then raise exception 'Invalid trusted Affil request context or missing consent' using errcode='22023'; end if;
 if coalesce(p_context#>>'{transaction,id}','')<>p_transaction::text
   or coalesce(p_context#>>'{transaction,propertyId}','')<>p_property::text
   or coalesce(p_context#>>'{transaction,enquiryId}','')<>p_enquiry::text
   or coalesce(p_context#>>'{property,id}','')<>p_property::text
   or coalesce(p_context#>>'{enquiry,id}','')<>p_enquiry::text
   or coalesce(p_context#>>'{enquiry,viewerUserId}','')<>p_affil_user::text
   or coalesce(p_context#>>'{buyer,id}','')<>p_affil_user::text
   or p_context#>>'{property,listingPurpose}' is distinct from 'sale'
   or p_context->'seller' is distinct from 'null'::jsonb
   or coalesce(p_context#>>'{property,stateCode}','')<>p_state_code
   or coalesce(p_context#>>'{transaction,remittanceStatus}','') not in ('pending_remittance','remittance_received','disputed')
   or nullif(p_context->>'sourceVersion','') is null
   or not isfinite((p_context->>'fetchedAt')::timestamptz) then
   raise exception 'Affil request context references or values do not agree' using errcode='23514';
 end if;
 perform pg_advisory_xact_lock(pg_catalog.hashtextextended(p_transaction::text,0)); if not exists (
   select 1 from public.transactions t
   join public.inquiries i on i.id=t.inquiry_id and i.listing_id=t.listing_id and i.viewer_id=p_affil_user
   join public.properties p on p.id=t.listing_id
   where t.id=p_transaction and t.listing_id=p_property and t.inquiry_id=p_enquiry
     and p.listing_purpose='sale'::public.listing_purpose and p.country ilike 'nigeria'
     and p.status in ('active'::public.property_status,'sold'::public.property_status)
     and i.status<>'cancelled'::public.inquiry_status
 ) then raise exception 'Authoritative Affil transaction context unavailable' using errcode='23514'; end if;
 select lp.id into buyer from public.lx_profiles lp
  join public.profiles ap on ap.id=lp.id
  where lp.id=p_affil_user and lp.account_type='buyer' and lp.account_status='active'
    and ap.active_role='viewer'::public.user_role and ap.is_email_verified;
 if buyer is null then raise exception 'Active verified shared Affil Homes buyer identity required' using errcode='42501'; end if;
 select * into existing from public.lx_cases where affil_transaction_id=p_transaction for update;
 if found then
  if existing.buyer_user_id is distinct from buyer or existing.marketplace_property_id<>p_property::text or existing.affil_property_id<>p_property or existing.affil_inquiry_id<>p_enquiry
    or not exists(select 1 from public.lx_affil_case_contexts x where x.case_id=existing.id and x.affil_transaction_id=p_transaction and x.affil_property_id=p_property and x.affil_enquiry_id=p_enquiry and x.affil_buyer_user_id=p_affil_user and x.affil_seller_user_id is null) then
   raise exception 'Transaction is already linked to another legal request' using errcode='23505';
  end if;
  return query select existing.id,false; return;
 end if;
 select a.organization_id into firm from public.lx_firm_state_assignments a
  join public.lx_firms f on f.organization_id=a.organization_id and f.application_status='approved'
  where a.state_code=p_state_code and (f.approval_expires_at is null or f.approval_expires_at>=current_date);
 if firm is null then raise exception 'No active approved firm is assigned to this state' using errcode='23514'; end if;
 select display_name into buyer_name from public.lx_profiles where id=buyer;
 fetched:=(p_context->>'fetchedAt')::timestamptz;
 case_ref:='LX-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
 insert into public.lx_cases(case_number,marketplace_transaction_id,marketplace_property_id,affil_transaction_id,affil_property_id,affil_inquiry_id,property_state_code,property_snapshot,buyer_user_id,seller_user_id,legal_firm_id,requested_service,status)
 values(case_ref,p_transaction::text,p_property::text,p_transaction,p_property,p_enquiry,p_state_code,
  jsonb_build_object('address',p_context#>>'{property,address}','transaction_type','purchase','buyer_name',buyer_name,'seller_name',null,'party_data_source','affil_verified_buyer_seller_unverified','marketplace_context_status','partial','marketplace_context_fetched_at',fetched,'marketplace_enquiry_id',p_enquiry,'affil_inquiry_status',p_context#>>'{enquiry,status}','affil_listing_status',p_context#>>'{property,status}','affil_transaction_remittance_status',p_context#>>'{transaction,remittanceStatus}','purchase_completion','not_asserted','seller_identity_status','unverified','affil_context_consent',true,'affil_context_consent_at',now()),
  buyer,null,firm,'Property title and document verification','awaiting_firm_acceptance') returning id into new_case;
 insert into public.lx_legal_requests(case_id,requested_by,transaction_type,request_status) values(new_case,buyer,'purchase','assigned');
 insert into public.lx_affil_case_contexts(case_id,affil_transaction_id,affil_property_id,affil_enquiry_id,affil_buyer_user_id,affil_seller_user_id,context_snapshot,source_version,fetched_at,correlation_id)
 values(new_case,p_transaction,p_property,p_enquiry,p_affil_user,null,p_context,p_context->>'sourceVersion',fetched,p_assertion_id);
 insert into public.lx_case_events(case_id,actor_id,action,metadata) values(new_case,buyer,'Create verification request from Affil Homes',jsonb_build_object('source','affil_homes','transaction_id',p_transaction,'property_id',p_property,'enquiry_id',p_enquiry,'seller_identity','unverified','purchase_completion','not_asserted','user_consented_to_marketplace_context',true));
 insert into public.lx_audit_logs(actor_id,action,entity_type,entity_id,details) values(buyer,'Create Affil Homes legal request','case',new_case::text,jsonb_build_object('source','affil_homes','transaction_id',p_transaction,'state_code',p_state_code,'seller_identity','unverified'));
 insert into public.lx_marketplace_integration_audit(correlation_id,actor_id,case_id,action,outcome,metadata) values(p_assertion_id,buyer,new_case,'legal_request_created','created',jsonb_build_object('property_id',p_property,'enquiry_id',p_enquiry,'seller_identity','unverified'));
 return query select new_case,true;
end; $$;
revoke all on function public.lx_create_affil_legal_request(uuid,uuid,uuid,uuid,uuid,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.lx_create_affil_legal_request(uuid,uuid,uuid,uuid,uuid,text,jsonb,boolean) to service_role;
comment on function public.lx_create_affil_legal_request(uuid,uuid,uuid,uuid,uuid,text,jsonb,boolean) is 'Creates one case only from an Affil-signed context that references existing linked inquiry, listing, buyer and transaction rows, after explicit marketplace-context consent. Never asserts purchase completion or legal seller identity.';


-- Preserve historic cross-project link rows for retention, but disable them as
-- an authorization source under the shared Auth UUID architecture.
revoke all on public.lx_affil_identity_link_challenges, public.lx_affil_identity_links, public.lx_affil_link_rate_limits from public, anon, authenticated, service_role;
revoke all on function public.lx_complete_affil_identity_link(text,uuid,uuid,uuid,uuid) from public, anon, authenticated, service_role;
revoke all on function public.lx_create_affil_identity_link_challenge(text,uuid,timestamptz,uuid) from public, anon, authenticated, service_role;
comment on table public.lx_affil_identity_links is 'Deprecated legacy cross-project identity map. Shared authentication uses the same Affil Auth UUID; rows are retained for audit and are not used for authorization.';

revoke all on public.external_identity_link_challenges, public.external_identity_links, public.external_identity_link_audit from public, anon, authenticated, service_role;
revoke all on function public.confirm_external_identity_link(uuid,uuid,text,text,text) from public, anon, authenticated, service_role;
comment on table public.external_identity_links is 'Deprecated legacy cross-project identity map. Shared authentication uses the same Affil Auth UUID; rows are retained for audit and are not used for authorization.';



