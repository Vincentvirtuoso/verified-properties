-- 056_notifications.sql

create table if not exists public.notifications (
  id             uuid primary key default gen_random_uuid(),
  recipient_id   uuid not null references auth.users(id) on delete cascade,
  kind           text not null check (char_length(kind) between 3 and 80),
  data           jsonb not null default '{}'::jsonb,
  email_status   text not null default 'none'
                 check (email_status in ('none', 'pending', 'sent', 'failed')),
  email_attempts int not null default 0,
  created_at     timestamptz not null default now(),
  read_at        timestamptz
);

create index if not exists notifications_recipient_recent
  on public.notifications (recipient_id, created_at desc);
create index if not exists notifications_unread
  on public.notifications (recipient_id) where read_at is null;
create index if not exists notifications_email_pending
  on public.notifications (created_at) where email_status = 'pending';

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;

drop policy if exists "users read own notifications" on public.notifications;
create policy "users read own notifications"
  on public.notifications for select to authenticated
  using (recipient_id = auth.uid());

-- Realtime, so the bell updates without a refresh. RLS still applies.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- Only server code and triggers create notifications. Clients can't.
create or replace function public.notify_user(
  _recipient uuid,
  _kind      text,
  _data      jsonb default '{}'::jsonb,
  _email     boolean default false
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  _id uuid;
begin
  insert into public.notifications (recipient_id, kind, data, email_status)
  values (
    _recipient,
    _kind,
    coalesce(_data, '{}'::jsonb),
    case when _email then 'pending' else 'none' end
  )
  returning id into _id;
  return _id;
end;
$$;

revoke execute on function public.notify_user(uuid, text, jsonb, boolean) from public, anon, authenticated;

-- Firm lifecycle events, sent to every staff member of the firm.
create or replace function public.notify_firm_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  _staff record;
  _kind  text;
  _email boolean := false;
begin
  -- Nothing relevant changed.
  if new.status = old.status
     and new.terms_acknowledged_at is not distinct from old.terms_acknowledged_at then
    return new;
  end if;

  if new.status = 'listed' and old.status <> 'listed' then
    _kind := 'firm.listed';
  elsif new.status = 'suspended' and old.status <> 'suspended' then
    _kind := 'firm.suspended';
    _email := true;
  elsif old.status = 'listed' and new.status = 'draft' and new.terms_acknowledged_at is null then
    -- A material terms publish clears acceptance and pauses the firm.
    _kind := 'firm.paused';
    _email := true;
  else
    return new;
  end if;

  for _staff in
    select ma.user_id
    from public.marketing_access ma
    where ma.firm_id = new.id
      and ma.revoked_at is null
  loop
    perform public.notify_user(
      _staff.user_id,
      _kind,
      jsonb_build_object('firm_id', new.id),
      _email
    );
  end loop;

  return new;
end;
$$;

drop trigger if exists legal_firms_notify on public.legal_firms;
create trigger legal_firms_notify
  after update on public.legal_firms
  for each row execute function public.notify_firm_status_change();

-- Read state. Users can only change their own rows.
create or replace function public.mark_notification_read(_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.notifications
  set read_at = now()
  where id = _id
    and recipient_id = auth.uid()
    and read_at is null;
$$;

create or replace function public.mark_all_notifications_read()
returns void
language sql
security definer
set search_path = public
as $$
  update public.notifications
  set read_at = now()
  where recipient_id = auth.uid()
    and read_at is null;
$$;

revoke execute on function public.mark_notification_read(uuid) from public, anon;
revoke execute on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;
grant execute on function public.mark_all_notifications_read() to authenticated;