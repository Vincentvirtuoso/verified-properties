\set ON_ERROR_STOP 1
-- Run against a fresh schema after migrations 001 through 041.
-- c1 = company owner, c2 = assigned listing owner, c3 = inbox admin,
-- c4 = unauthorized outsider, c5 = buyer.
begin;
insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data) values
 ('aaaaaaaa-0000-0000-0000-000000000001','owner@x.test',now(),'{}'),
 ('aaaaaaaa-0000-0000-0000-000000000002','agent@x.test',now(),'{}'),
 ('aaaaaaaa-0000-0000-0000-000000000003','manager@x.test',now(),'{}'),
 ('aaaaaaaa-0000-0000-0000-000000000004','outsider@x.test',now(),'{}'),
 ('aaaaaaaa-0000-0000-0000-000000000005','buyer@x.test',now(),'{}');

insert into public.companies(id, name, slug, type, contact_email, verification_status, owner_id)
values ('bbbbbbbb-0000-0000-0000-000000000001','Realtime Co','realtime-co','developer','co@x.test','verified','aaaaaaaa-0000-0000-0000-000000000001');

insert into public.company_members(company_id, user_id, role, permissions) values
 ('bbbbbbbb-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000002','member','[]'),
 ('bbbbbbbb-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000003','admin','["manage_enquiries"]');

insert into public.properties(id, slug, title, category, property_type, owner_id, owner_type,
                              listing_purpose, address, city, state, status)
values ('cccccccc-0000-0000-0000-000000000001','realtime-home','Realtime home','residential',
        'apartment','aaaaaaaa-0000-0000-0000-000000000002','company','sale',
        '1 Test Road','Lagos','Lagos','active');

set role authenticated;
set request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000005';
select 'T1 buyer creates enquiry',
  create_enquiry('cccccccc-0000-0000-0000-000000000001','Buyer','+2348000000000','First message') is not null;

set request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000002';
select 'T2 assigned agent sees unread buyer message (expect 1)', unread_count
from get_enquiry_unread_counts();

set request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000003';
select 'T3 authorized manager lists company enquiry (expect 1)', count(*)
from get_company_enquiries('bbbbbbbb-0000-0000-0000-000000000001');
select 'T4 company result contains assigned user (expect c2)', agent_id
from get_company_enquiries('bbbbbbbb-0000-0000-0000-000000000001');
select 'T5 manager RPC reads company conversation (expect 1)', count(*)
from get_company_enquiry_messages('cccccccc-0000-0000-0000-000000000001');
select 'T6 manager cannot directly select participant table (expect 0)', count(*)
from public.inquiry_messages;
select 'T7 manager channel authorization (expect true)',
  can_receive_company_enquiry_broadcast('company-enquiries:bbbbbbbb-0000-0000-0000-000000000001');
select mark_enquiry_read('cccccccc-0000-0000-0000-000000000001');
select 'T8 manager read state is persisted (expect 0)', unread_count
from get_enquiry_unread_counts();

set request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000001';
select 'T9 owner has separate unread state (expect 1)', unread_count
from get_enquiry_unread_counts();

set request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000005';
select create_enquiry('cccccccc-0000-0000-0000-000000000001','Buyer','+2348000000000','Second message');

set request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000003';
select 'T10 new message increments unread after read (expect 1)', unread_count
from get_enquiry_unread_counts();
select get_company_enquiry_messages('cccccccc-0000-0000-0000-000000000001'); -- allowed
do $$
begin
  insert into public.inquiry_messages(inquiry_id, sender_id, sender_type, content)
  values ('cccccccc-0000-0000-0000-000000000001',auth.uid(),'viewer','Not assigned');
  raise exception 'unassigned company manager unexpectedly replied';
exception when insufficient_privilege then
  null;
end;
$$;

set request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000004';
do $$
begin
  perform * from public.get_company_enquiries('bbbbbbbb-0000-0000-0000-000000000001');
  raise exception 'unauthorized user unexpectedly listed company enquiries';
exception when insufficient_privilege then
  null;
end;
$$;
do $$
begin
  perform * from public.get_company_enquiry_messages('cccccccc-0000-0000-0000-000000000001');
  raise exception 'unauthorized user unexpectedly read company messages';
exception when insufficient_privilege then
  null;
end;
$$;
select 'T11 outsider broadcast authorization (expect false)',
  can_receive_company_enquiry_broadcast('company-enquiries:bbbbbbbb-0000-0000-0000-000000000001');

reset role;
select 'T12 company has no live AI plan (expect false)',
  public.ai_subscription_is_live('company','bbbbbbbb-0000-0000-0000-000000000001');
set role authenticated;
set request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000002';
insert into public.inquiry_messages(inquiry_id, sender_id, sender_type, content)
values ('cccccccc-0000-0000-0000-000000000001',auth.uid(),'viewer','Assigned reply without AI plan');
select 'T13 assigned company agent reply is ordinary text (expect cs_agent)', sender_type
from public.inquiry_messages
where content='Assigned reply without AI plan';
select 'T14 agent inbox has two unread buyer messages (expect 2)', unread_count
from get_enquiry_unread_counts();
reset role;
rollback;
