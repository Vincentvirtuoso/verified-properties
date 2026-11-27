alter table public.legal_firms
  add column property_types text[] not null default '{}'
  constraint property_types_allowed check (
    property_types <@ array['residential', 'commercial', 'land']::text[]
  );

-- 2. States a firm serves. Lowercase slugs such as 'lagos', 'fct', 'rivers'.
--    The admin site validates these against the full state list.
alter table public.legal_firms
  add column service_states text[] not null default '{}';

-- 3. Public view: add the filter fields.
create or replace view public.legal_firms_public as
  select id, name, slug, practice_areas, city, state,
         verification_status, verified_at,
         property_types, service_states
  from public.legal_firms
  where status = 'listed'
    and verification_status = 'verified';

grant select on public.legal_firms_public to anon, authenticated;

-- 4. Admins must be able to set the new fields directly.
grant insert (property_types, service_states)
  on public.legal_firms to authenticated;

grant update (property_types, service_states)
  on public.legal_firms to authenticated;