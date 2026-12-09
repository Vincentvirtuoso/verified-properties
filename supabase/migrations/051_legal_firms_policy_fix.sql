-- 053_legal_firms_policy_fix.sql

grant execute on function public.is_current_active_platform_admin() to authenticated;

drop policy if exists "active admins read legal firms" on public.legal_firms;
drop policy if exists "active admins insert legal firms" on public.legal_firms;
drop policy if exists "active admins update legal firms" on public.legal_firms;

create policy "active admins read legal firms"
  on public.legal_firms for select to authenticated
  using (public.is_current_active_platform_admin());

create policy "active admins insert legal firms"
  on public.legal_firms for insert to authenticated
  with check (public.is_current_active_platform_admin());

create policy "active admins update legal firms"
  on public.legal_firms for update to authenticated
  using (public.is_current_active_platform_admin())
  with check (public.is_current_active_platform_admin());