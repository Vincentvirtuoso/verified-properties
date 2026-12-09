grant execute on function public.is_current_active_platform_admin() to authenticated;

drop policy if exists "super admins upload legal firm evidence" on storage.objects;
drop policy if exists "super admins read legal firm evidence" on storage.objects;

create policy "super admins upload legal firm evidence"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'legal-firm-evidence'
    and public.has_role(auth.uid(), 'super_admin')
    and public.is_current_active_platform_admin()
  );

create policy "super admins read legal firm evidence"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'legal-firm-evidence'
    and public.has_role(auth.uid(), 'super_admin')
    and public.is_current_active_platform_admin()
  );