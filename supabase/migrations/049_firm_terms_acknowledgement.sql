alter table public.legal_firms
  add column if not exists terms_version text,
  add column if not exists terms_acknowledged_at timestamptz;

alter table public.legal_firms drop constraint if exists listed_needs_terms;
alter table public.legal_firms add constraint listed_needs_terms check (
  status <> 'listed' or terms_acknowledged_at is not null
);

-- Admins can't set the acknowledgment; the firm does it through firm_acknowledge_terms (049).
revoke update (terms_version, terms_acknowledged_at) on public.legal_firms from authenticated;