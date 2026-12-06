-- Company inbox message access, private Realtime broadcasts, and per-user
-- unread state. Message-table RLS and assigned-agent reply rules stay intact.

create or replace function public.get_company_enquiry_messages(_inquiry_id uuid)
returns table (
  id uuid,
  sender_type text,
  content text,
  sent_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1
    from public.inquiries i
    join public.properties p on p.id = i.listing_id
    join public.company_members m on m.user_id = p.owner_id
    where i.id = _inquiry_id
      and p.owner_type = 'company'
      and public.can_manage_company_enquiries(m.company_id)
  ) then
    raise exception 'not_authorised' using errcode = '42501';
  end if;

  return query
  select im.id, im.sender_type, im.content, im.sent_at
  from public.inquiry_messages im
  where im.inquiry_id = _inquiry_id
  order by im.sent_at, im.id;
end;
$$;

revoke all on function public.get_company_enquiry_messages(uuid)
  from public, anon, service_role;
grant execute on function public.get_company_enquiry_messages(uuid)
  to authenticated;

-- Migration 039 referenced properties.company_id, which is not a column in
-- this schema. Resolve company listings through their owner's membership,
-- matching the earlier company inbox implementation and current data model.
create or replace function public.get_company_enquiries(_company_id uuid)
returns table (
  id uuid,
  listing_id uuid,
  listing_title text,
  listing_slug text,
  listing_image text,
  viewer_id uuid,
  viewer_name text,
  viewer_avatar text,
  contact_phone text,
  agent_id uuid,
  agent_name text,
  agent_avatar text,
  stage text,
  status public.inquiry_status,
  last_message text,
  last_sender_type text,
  last_event_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_company_enquiries(_company_id) then
    raise exception 'not_authorised' using errcode = '42501';
  end if;

  return query
  select
    i.id,
    i.listing_id,
    pr.title,
    pr.slug,
    (select pi.url from public.property_images pi
      where pi.property_id = pr.id order by pi.sort_order limit 1),
    i.viewer_id,
    coalesce(i.contact_name, v.name),
    v.avatar,
    case when i.assigned_cs_agent = auth.uid() then i.contact_phone end,
    i.assigned_cs_agent,
    a.name,
    a.avatar,
    i.stage,
    i.status,
    lm.content,
    lm.sender_type,
    coalesce(lm.sent_at, i.created_at),
    i.created_at
  from public.inquiries i
  join public.properties pr on pr.id = i.listing_id
  join public.company_members m
    on m.user_id = pr.owner_id and m.company_id = _company_id
  join public.profiles v on v.id = i.viewer_id
  left join public.profiles a on a.id = i.assigned_cs_agent
  left join lateral (
    select im.content, im.sender_type, im.sent_at
    from public.inquiry_messages im
    where im.inquiry_id = i.id
    order by im.sent_at desc
    limit 1
  ) lm on true
  where pr.owner_type = 'company'
  order by coalesce(lm.sent_at, i.created_at) desc;
end;
$$;

revoke all on function public.get_company_enquiries(uuid)
  from public, anon, service_role;
grant execute on function public.get_company_enquiries(uuid)
  to authenticated;

create table if not exists public.enquiry_read_state (
  enquiry_id uuid not null references public.inquiries(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (enquiry_id, user_id)
);

alter table public.enquiry_read_state enable row level security;
revoke all on public.enquiry_read_state from public, anon, authenticated;
grant select, insert, update, delete on public.enquiry_read_state to service_role;

create or replace function public.can_access_enquiry(p_inquiry_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.inquiries i
    join public.properties p on p.id = i.listing_id
    where i.id = p_inquiry_id
      and (
        i.viewer_id = (select auth.uid())
        or i.assigned_cs_agent = (select auth.uid())
        or (
          p.owner_type = 'company'
          and exists (
            select 1
            from public.company_members m
            where m.user_id = p.owner_id
              and public.can_manage_company_enquiries(m.company_id)
          )
        )
      )
  );
$$;

revoke all on function public.can_access_enquiry(uuid) from public, anon, service_role;
grant execute on function public.can_access_enquiry(uuid) to authenticated;

create or replace function public.mark_enquiry_read(_inquiry_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.can_access_enquiry(_inquiry_id) then
    raise exception 'not_authorised' using errcode = '42501';
  end if;

  insert into public.enquiry_read_state (enquiry_id, user_id, last_read_at)
  values (_inquiry_id, auth.uid(), now())
  on conflict (enquiry_id, user_id)
  do update set last_read_at = excluded.last_read_at;
end;
$$;

revoke all on function public.mark_enquiry_read(uuid) from public, anon, service_role;
grant execute on function public.mark_enquiry_read(uuid) to authenticated;

create or replace function public.get_enquiry_unread_counts()
returns table (enquiry_id uuid, unread_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to view enquiry counts' using errcode = '42501';
  end if;

  return query
  select i.id, count(im.id)::bigint
  from public.inquiries i
  join public.properties p on p.id = i.listing_id
  left join public.enquiry_read_state rs
    on rs.enquiry_id = i.id and rs.user_id = auth.uid()
  left join public.inquiry_messages im
    on im.inquiry_id = i.id
   and im.sender_id is distinct from auth.uid()
   and im.sent_at >= coalesce(rs.last_read_at, i.created_at)
  where i.viewer_id = auth.uid()
     or i.assigned_cs_agent = auth.uid()
     or (
       p.owner_type = 'company'
       and exists (
         select 1
         from public.company_members m
         where m.user_id = p.owner_id
           and public.can_manage_company_enquiries(m.company_id)
       )
     )
  group by i.id, rs.last_read_at, i.created_at;
end;
$$;

revoke all on function public.get_enquiry_unread_counts() from public, anon, service_role;
grant execute on function public.get_enquiry_unread_counts() to authenticated;

create or replace function public.can_receive_company_enquiry_broadcast(p_topic text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_company_id_text text;
begin
  if auth.uid() is null or p_topic not like 'company-enquiries:%' then
    return false;
  end if;

  v_company_id_text := split_part(p_topic, ':', 2);
  if v_company_id_text !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return false;
  end if;

  return public.can_manage_company_enquiries(v_company_id_text::uuid);
end;
$$;

revoke all on function public.can_receive_company_enquiry_broadcast(text)
  from public, anon, service_role;
grant execute on function public.can_receive_company_enquiry_broadcast(text)
  to authenticated;

drop policy if exists "Company enquiry managers receive private broadcasts"
  on realtime.messages;
create policy "Company enquiry managers receive private broadcasts"
  on realtime.messages
  for select
  to authenticated
  using (
    extension = 'broadcast'
    and public.can_receive_company_enquiry_broadcast(realtime.topic())
  );

create or replace function public.broadcast_company_enquiry_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company_id uuid;
begin
  select m.company_id into v_company_id
  from public.inquiries i
  join public.properties p on p.id = i.listing_id
  join public.company_members m on m.user_id = p.owner_id
  where i.id = new.inquiry_id
    and p.owner_type = 'company'
  limit 1;

  if v_company_id is not null then
    perform realtime.send(
      jsonb_build_object(
        'id', new.id,
        'inquiry_id', new.inquiry_id,
        'sender_id', new.sender_id,
        'sender_type', new.sender_type,
        'content', new.content,
        'sent_at', new.sent_at
      ),
      'message_insert',
      'company-enquiries:' || v_company_id::text,
      true
    );
  end if;

  return new;
end;
$$;

drop trigger if exists inquiry_messages_company_broadcast on public.inquiry_messages;
create trigger inquiry_messages_company_broadcast
after insert on public.inquiry_messages
for each row execute function public.broadcast_company_enquiry_message();
