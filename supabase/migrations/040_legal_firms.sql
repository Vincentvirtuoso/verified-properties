create table public.legal_firms (
  id                       uuid primary key default gen_random_uuid(),
  name                     text not null check (char_length(btrim(name)) between 2 and 200),
  slug                     text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  practice_areas           text[] not null default '{}',
  city                     text,
  state                    text,
  status                   text not null default 'draft'
                           check (status in ('draft', 'listed', 'suspended')),
  verification_status      text not null default 'unverified'
                           check (verification_status in ('unverified', 'pending', 'verified', 'rejected')),
  verified_at              timestamptz,
  verified_by              uuid references auth.users(id) on delete set null,
  verification_reason      text,
  verification_evidence    text[] not null default '{}',   -- storage paths, admin-only
  internal_contact_email   text,
  internal_notes           text,
  created_by               uuid references auth.users(id) on delete set null default auth.uid(),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint verified_needs_evidence check (
    verification_status <> 'verified'
    or (verified_at is not null and verified_by is not null and cardinality(verification_evidence) > 0)
  )
);

alter table public.legal_firms enable row level security;

-- Active admins (admin or super_admin, not suspended) can read and manage firms.
create policy "active admins read legal firms"
  on public.legal_firms for select to authenticated
  using (public.is_active_platform_admin(auth.uid()));

create policy "active admins insert legal firms"
  on public.legal_firms for insert to authenticated
  with check (public.is_active_platform_admin(auth.uid()));

create policy "active admins update legal firms"
  on public.legal_firms for update to authenticated
  using (public.is_active_platform_admin(auth.uid()))
  with check (public.is_active_platform_admin(auth.uid()));

-- Column-level privileges: admins can edit listing fields directly,
-- but verification fields can only change through the super-admin function below.
revoke all on public.legal_firms from anon, authenticated;

grant select on public.legal_firms to authenticated;

grant insert (name, slug, practice_areas, city, state, status,
              internal_contact_email, internal_notes, created_by)
  on public.legal_firms to authenticated;

grant update (name, slug, practice_areas, city, state, status,
              internal_contact_email, internal_notes, updated_at)
  on public.legal_firms to authenticated;

-- Keep updated_at accurate without relying on the admin site.
create or replace function public.touch_legal_firm()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger legal_firms_touch
  before update on public.legal_firms
  for each row execute function public.touch_legal_firm();

-- Super admins only: set a verification decision, with the evidence it rests on.
create or replace function public.super_admin_set_firm_verification(
  _firm_id  uuid,
  _decision text,            -- 'verify', 'reject', 'unverify'
  _reason   text,
  _evidence text[] default '{}'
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
  if _decision not in ('verify', 'reject', 'unverify') then
    raise exception 'Invalid decision';
  end if;
  if coalesce(btrim(_reason), '') = '' then
    raise exception 'A reason is required';
  end if;

  select * into _f from public.legal_firms where id = _firm_id;
  if _f.id is null then
    raise exception 'Not found';
  end if;

  if _decision = 'verify' and cardinality(_evidence) = 0 then
    raise exception 'Attach the evidence the verification rests on';
  end if;

  update public.legal_firms
  set verification_status = case _decision
        when 'verify' then 'verified'
        when 'reject' then 'rejected'
        else 'unverified'
      end,
      verified_at = case when _decision = 'verify' then now() else null end,
      verified_by = case when _decision = 'verify' then auth.uid() else null end,
      verification_reason = btrim(_reason),
      verification_evidence = case when _decision = 'verify' then _evidence else '{}' end
  where id = _firm_id;

  perform public.log_admin_action(
    'legal_firm.' || _decision, 'legal_firm', _firm_id, _reason,
    jsonb_build_object('evidence_count', cardinality(_evidence))
  );
end;
$$;

revoke execute on function public.super_admin_set_firm_verification(uuid, text, text, text[]) from public, anon;

-- Public directory: listed firms only, public columns only.
create view public.legal_firms_public as
  select id, name, slug, practice_areas, city, state,
         verification_status, verified_at
  from public.legal_firms
  where status = 'listed';

comment on view public.legal_firms_public is
  'Public consultant directory. Listed firms only. Verification status shown; evidence and contact details excluded.';

grant select on public.legal_firms_public to anon, authenticated;