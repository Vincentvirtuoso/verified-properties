-- Use Supabase Auth as the source of truth when checking verified email.
-- This narrowly scoped function exposes only the caller's own confirmation state.
create or replace function public.current_user_email_is_confirmed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users as u
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
  );
$$;

revoke all on function public.current_user_email_is_confirmed()
  from public, anon, service_role;
grant execute on function public.current_user_email_is_confirmed() to authenticated;

-- Keep the existing invoker/RLS behavior and require confirmed Auth email
-- before creating or messaging an enquiry through either UI or direct RPC.
create or replace function public.create_enquiry(
  _listing_id uuid,
  _contact_name text,
  _contact_phone text,
  _message text
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  _id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to send an enquiry' using errcode = '42501';
  end if;

  if not public.current_user_email_is_confirmed() then
    raise exception 'Confirm your email address before sending enquiries'
      using errcode = '42501';
  end if;

  select id into _id
  from public.inquiries
  where listing_id = _listing_id
    and viewer_id = auth.uid()
    and status in ('open', 'in_progress');

  if _id is null then
    insert into public.inquiries (listing_id, viewer_id, contact_name, contact_phone)
    values (_listing_id, auth.uid(), btrim(_contact_name), btrim(_contact_phone))
    returning id into _id;
  else
    update public.inquiries
    set contact_name = btrim(_contact_name), contact_phone = btrim(_contact_phone)
    where id = _id;
  end if;

  insert into public.inquiry_messages (inquiry_id, sender_id, sender_type, content)
  values (_id, auth.uid(), 'viewer', _message);

  return _id;
end;
$$;
