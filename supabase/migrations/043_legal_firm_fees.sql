-- 1. Fee fields on the firm record.
alter table public.legal_firms
  add column fee_basis text not null default 'quote_only'
    check (fee_basis in ('fixed', 'range', 'quote_only')),
  add column fee_min_ngn numeric(14,2) check (fee_min_ngn >= 0),
  add column fee_max_ngn numeric(14,2) check (fee_max_ngn >= 0),
  add column fee_note text check (char_length(fee_note) <= 500),
  add column fee_verification_status text not null default 'unverified'
    check (fee_verification_status in ('unverified', 'pending', 'verified', 'rejected')),
  add column fee_verified_at timestamptz,
  add column fee_verified_by uuid references auth.users(id) on delete set null,
  add column fee_evidence text[] not null default '{}',
  add constraint fee_shape check (
    (fee_basis = 'quote_only' and fee_min_ngn is null and fee_max_ngn is null)
    or (fee_basis = 'fixed' and fee_min_ngn is not null and fee_max_ngn is null)
    or (fee_basis = 'range' and fee_min_ngn is not null and fee_max_ngn >= fee_min_ngn)
  ),
  add constraint fee_verified_needs_evidence check (
    fee_verification_status <> 'verified'
    or (fee_verified_at is not null and fee_verified_by is not null
        and cardinality(fee_evidence) > 0 and fee_basis <> 'quote_only')
  );

-- 2. Admins can set the fee amounts. Verification columns stay locked.
grant insert (fee_basis, fee_min_ngn, fee_max_ngn, fee_note)
  on public.legal_firms to authenticated;
grant update (fee_basis, fee_min_ngn, fee_max_ngn, fee_note)
  on public.legal_firms to authenticated;

-- 3. Changing the fee clears its verification.
create or replace function public.reset_firm_fee_verification()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (new.fee_basis, new.fee_min_ngn, new.fee_max_ngn)
     is distinct from (old.fee_basis, old.fee_min_ngn, old.fee_max_ngn) then
    new.fee_verification_status := 'unverified';
    new.fee_verified_at := null;
    new.fee_verified_by := null;
    new.fee_evidence := '{}';
  end if;
  return new;
end;
$$;

create trigger legal_firm_fee_reset
  before update on public.legal_firms
  for each row execute function public.reset_firm_fee_verification();

-- 4. Super admins only: verify or reject a firm's fee, with evidence.
create or replace function public.super_admin_set_fee_verification(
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
    raise exception 'Attach the fee evidence this verification rests on';
  end if;

  update public.legal_firms
  set fee_verification_status = case _decision
        when 'verify' then 'verified'
        when 'reject' then 'rejected'
        else 'unverified'
      end,
      fee_verified_at = case when _decision = 'verify' then now() else null end,
      fee_verified_by = case when _decision = 'verify' then auth.uid() else null end,
      fee_evidence    = case when _decision = 'verify' then _evidence else '{}' end
  where id = _firm_id;

  perform public.log_admin_action(
    'legal_firm_fee.' || _decision, 'legal_firm', _firm_id, _reason,
    jsonb_build_object('evidence_count', cardinality(_evidence))
  );
end;
$$;

revoke execute on function public.super_admin_set_fee_verification(uuid, text, text, text[]) from public, anon;

-- 5. Public view: fee fields appear only when Affilhomes has verified them.
create or replace view public.legal_firms_public as
  select id, name, slug, practice_areas, city, state,
         verification_status, verified_at,
         property_types, service_states,
         fee_verification_status,
         case when fee_verification_status = 'verified' then fee_basis end     as fee_basis,
         case when fee_verification_status = 'verified' then fee_min_ngn end   as fee_min_ngn,
         case when fee_verification_status = 'verified' then fee_max_ngn end   as fee_max_ngn,
         case when fee_verification_status = 'verified' then fee_note end      as fee_note,
         case when fee_verification_status = 'verified' then fee_verified_at end as fee_verified_at
  from public.legal_firms
  where status = 'listed'
    and verification_status = 'verified';

grant select on public.legal_firms_public to anon, authenticated;