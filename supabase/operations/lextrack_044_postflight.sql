-- READ ONLY. Run on the same authorized NON-PRODUCTION database after 044.
-- Compare counts / checks with the saved preflight output before using the app.

select current_database() as database_name,
       current_user as database_role,
       current_setting('server_version') as postgres_version;

-- Every LEXTRACK table should have RLS enabled. Review any false value as a blocker.
select c.relname as table_name, c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as rls_forced
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and left(c.relname,3)='lx_' and c.relkind in ('r','p')
order by c.relname;

-- Confirm all shared-context foreign keys exist and are validated. The clearance FK
-- is intentionally NOT VALID initially to preserve pre-existing legacy rows.
select conname, convalidated, pg_get_constraintdef(oid) as definition
from pg_constraint
where conname in ('transactions_lextrack_context_unique','inquiries_lextrack_context_unique',
                  'lx_cases_marketplace_context_all_or_none','lx_cases_transaction_context_fk',
                  'lx_cases_inquiry_buyer_context_fk','lx_affil_case_transaction_context_fk',
                  'lx_affil_case_buyer_profile_fk','lextrack_clearance_case_fk')
order by conname;

-- Must return zero before validating lextrack_clearance_case_fk. Do not delete or
-- rewrite orphan rows to force this to zero; investigate source-system case mapping.
select count(*) as orphan_clearance_case_references
from public.lextrack_clearance_verifications v
where not exists (select 1 from public.lx_cases c where c.id=v.case_id);

-- Canonical role mapping check; this returns only counts, not personal data.
select count(*) filter (where p.active_role='viewer' and lp.account_type='buyer') as buyer_matches,
       count(*) filter (where p.active_role in ('agent','company') and lp.account_type='seller') as seller_matches,
       count(*) filter (where lp.id is null) as missing_lex_profile,
       count(*) filter (where p.active_role='viewer' and lp.account_type<>'buyer') as buyer_mismatches,
       count(*) filter (where p.active_role in ('agent','company') and lp.account_type<>'seller') as seller_mismatches
from public.profiles p
left join public.lx_profiles lp on lp.id=p.id
where p.active_role in ('viewer','agent','company');

-- The deprecated standalone catalog and generic intake must not be accessible to
-- browser roles or service_role. Shared intake uses canonical Affil records.
select has_table_privilege('authenticated','public.lx_properties','select') as authenticated_can_read_legacy_properties,
       has_table_privilege('service_role','public.lx_properties','select') as service_can_read_legacy_properties,
       has_function_privilege('authenticated','public.lx_create_legal_request(text,text,text,text,text,text,text,jsonb,date)','execute') as authenticated_can_execute_legacy_intake,
       has_function_privilege('service_role','public.lx_create_legal_request(text,text,text,text,text,text,text,jsonb,date)','execute') as service_can_execute_legacy_intake,
       has_function_privilege('service_role','public.lx_create_affil_legal_request(uuid,uuid,uuid,uuid,uuid,text,jsonb,boolean)','execute') as service_can_execute_shared_intake;

-- The target bucket is private and has the intended limit/type configuration.
select id, public, file_size_limit, allowed_mime_types
from storage.buckets where id='lextrack-private';

-- Save these counts and compare with preflight to verify Affil records were unchanged.
select (select count(*) from public.profiles) as profile_rows,
       (select count(*) from public.properties) as property_rows,
       (select count(*) from public.inquiries) as inquiry_rows,
       (select count(*) from public.transactions) as transaction_rows,
       (select count(*) from public.lextrack_clearance_verifications) as clearance_rows,
       (select count(*) from public.lx_cases) as lextrack_case_rows;

-- Only after the orphan count is zero and the source-system mapping has been reviewed:
-- alter table public.lextrack_clearance_verifications
--   validate constraint lextrack_clearance_case_fk;
