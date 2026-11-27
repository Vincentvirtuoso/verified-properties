-- 1. Public directory: verified and listed firms only.
create or replace view public.legal_firms_public as
  select id, name, slug, practice_areas, city, state,
         verification_status, verified_at
  from public.legal_firms
  where status = 'listed'
    and verification_status = 'verified';

comment on view public.legal_firms_public is
  'Public consultant directory. Verified and listed firms only. Evidence, contact details and notes excluded.';

-- 2. Private bucket for verification evidence.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'legal-firm-evidence',
  'legal-firm-evidence',
  false,                                   -- never publicly readable
  10485760,                                -- 10 MB per file
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do nothing;

-- 3. Only active super admins can upload or read evidence.
--    No update or delete policy: evidence is kept as submitted.
create policy "super admins upload legal firm evidence"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'legal-firm-evidence'
    and public.has_role(auth.uid(), 'super_admin')
    and public.is_active_platform_admin(auth.uid())
  );

create policy "super admins read legal firm evidence"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'legal-firm-evidence'
    and public.has_role(auth.uid(), 'super_admin')
    and public.is_active_platform_admin(auth.uid())
  );