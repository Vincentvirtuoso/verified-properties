create or replace function public.jv_purchase_status(p_reference text)
returns text language sql stable security definer set search_path = public as $$
  select i.status
  from public.jv_purchase_intents i
  where i.reference = p_reference
    and i.purchased_by = auth.uid();
$$;

revoke execute on function public.jv_purchase_status(text) from public, anon;
grant execute on function public.jv_purchase_status(text) to authenticated;