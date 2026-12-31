\set ON_ERROR_STOP 0
-- Run on a fresh database after migrations 001 through 043.
-- Confirms challenge ownership, private call history, and fail-closed sale gating.
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000e1','buyer-e1@example.invalid','{"name":"Buyer E1"}'),
 ('00000000-0000-0000-0000-0000000000e2','seller-e1@example.invalid','{"name":"Seller E1"}'),
 ('00000000-0000-0000-0000-0000000000e3','stranger-e1@example.invalid','{"name":"Stranger E1"}');
insert into public.properties(id,slug,title,category,property_type,owner_id,owner_type,listing_purpose,address,city,state,status)
values ('22222222-0000-0000-0000-0000000000e1','lextrack-e1','LEXTRACK fixture','residential','apartment',
 '00000000-0000-0000-0000-0000000000e2','agent','sale','1 Test Way','Lagos','Lagos','active');
insert into public.inquiries(id,listing_id,viewer_id,assigned_cs_agent,status,stage)
values ('33333333-0000-0000-0000-0000000000e1','22222222-0000-0000-0000-0000000000e1',
 '00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000e2','open','qualification');

insert into public.external_identity_link_challenges(id,provider,affil_user_id,challenge_hash,expires_at)
values ('44444444-0000-0000-0000-0000000000e1','lextrack',
 '00000000-0000-0000-0000-0000000000e1',repeat('a',64),now()+interval '5 minutes');

set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000e1';
select 'L1 buyer sees own link challenge (expect 1)', count(*)
from public.external_identity_link_challenges;

set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000e2';
update public.properties set status='sold' where id='22222222-0000-0000-0000-0000000000e1'; -- expect error: clearance required
update public.enquiry_calls set summary='forged'; -- expect RLS denial (no update grant)
select 'L2 seller sees call row auto-created (expect 1)', count(*) from public.enquiry_calls;

set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000e3';
select 'L3 stranger sees no call records (expect 0)', count(*) from public.enquiry_calls;
select 'L4 stranger sees no challenges (expect 0)', count(*) from public.external_identity_link_challenges;
reset role;

select 'L5 property remains active (expect active)', status from public.properties
where id='22222222-0000-0000-0000-0000000000e1';
select 'L6 call row bound to real participants', buyer_id, seller_id from public.enquiry_calls
where inquiry_id='33333333-0000-0000-0000-0000000000e1';
