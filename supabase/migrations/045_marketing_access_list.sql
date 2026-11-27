create or replace function public.super_admin_list_marketing_access()
returns table (
  kind       text,
  id         uuid,
  email      text,
  name       text,
  role       text,
  status     text,
  created_at timestamptz,
  expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (public.has_role(auth.uid(), 'super_admin') and public.is_active_platform_admin(auth.uid())) then
    raise exception 'Super admins only' using errcode = '42501';
  end if;

  return query
  select
    'invite'::text,
    i.id,
    i.email::text,
    null::text,
    i.role::text,
    (case
       when i.revoked_at is not null then 'revoked'
       when i.claimed_at is not null then 'claimed'
       when i.expires_at <= now() then 'expired'
       else 'pending'
     end)::text,
    i.invited_at,
    i.expires_at
  from public.marketing_invites i
  where i.claimed_at is null and i.revoked_at is null

  union all

  select
    'grant'::text,
    ma.id,
    u.email::text,
    p.name::text,
    ma.role::text,
    'active'::text,
    ma.granted_at,
    null::timestamptz
  from public.marketing_access ma
  join auth.users u on u.id = ma.user_id
  left join public.profiles p on p.id = ma.user_id
  where ma.revoked_at is null;
end;
$$;

revoke execute on function public.super_admin_list_marketing_access() from public, anon;
grant execute on function public.super_admin_list_marketing_access() to authenticated;