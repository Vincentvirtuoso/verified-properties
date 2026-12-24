create or replace function public.jv_my_access()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_expires timestamptz;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select p.active_role::text into v_role from public.profiles p where p.id = v_uid;
  if v_role not in ('agent', 'company') then
    return jsonb_build_object('canBrowse', false, 'reason', 'role_not_eligible', 'expiresAt', null);
  end if;

  if not public.jv_viewer_is_verified(v_uid) then
    return jsonb_build_object('canBrowse', false, 'reason', 'not_eligible', 'expiresAt', null);
  end if;

  select max(s.expires_at) into v_expires
    from public.jv_subscriptions s
   where s.expires_at > now()
     and (
       (s.owner_type = 'agent' and s.owner_id = v_uid)
       or (s.owner_type = 'company' and s.owner_id in (
             select m.company_id from public.company_members m where m.user_id = v_uid))
     );

  if v_expires is null then
    return jsonb_build_object('canBrowse', false, 'reason', 'not_subscribed', 'expiresAt', null);
  end if;

  return jsonb_build_object('canBrowse', true, 'reason', 'subscribed', 'expiresAt', v_expires);
end $$;

revoke execute on function public.jv_my_access() from public, anon;
grant execute on function public.jv_my_access() to authenticated;