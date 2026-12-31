-- READ ONLY. Run only against the selected Affil Homes NON-PRODUCTION database.
-- This does not prove the target is non-production; operator must verify project ref.
-- STOP if required schema, migration history, or expected absence checks fail.

select current_database() as database_name,
       current_user as database_role,
       current_setting('server_version') as postgres_version,
       current_setting('transaction_read_only') as transaction_read_only;

-- Required Affil baseline columns consumed by migration 044.
with expected(table_name, column_name) as (values
  ('profiles','id'), ('profiles','name'), ('profiles','active_role'), ('profiles','is_email_verified'),
  ('properties','id'), ('properties','listing_purpose'), ('properties','status'), ('properties','address'), ('properties','state'), ('properties','country'),
  ('inquiries','id'), ('inquiries','listing_id'), ('inquiries','viewer_id'), ('inquiries','transaction_id'), ('inquiries','status'),
  ('transactions','id'), ('transactions','listing_id'), ('transactions','inquiry_id'), ('transactions','status'),
  ('external_identity_link_challenges','id'), ('external_identity_links','id'), ('external_identity_link_audit','id'),
  ('lextrack_clearance_verifications','id'), ('lextrack_clearance_verifications','case_id'),
  ('lextrack_context_access_audit','id'), ('enquiry_calls','id')
)
select e.table_name, e.column_name,
       case when c.column_name is null then 'MISSING' else 'present' end as result,
       c.data_type, c.udt_name
from expected e
left join information_schema.columns c
  on c.table_schema='public' and c.table_name=e.table_name and c.column_name=e.column_name
order by e.table_name, e.column_name;

-- Enum labels required by migration 044 and its request-context function.
select t.typname as enum_name, e.enumlabel, e.enumsortorder
from pg_type t
join pg_namespace n on n.oid=t.typnamespace
join pg_enum e on e.enumtypid=t.oid
where n.nspname='public'
  and t.typname in ('user_role','listing_purpose','property_status','inquiry_status','transaction_status')
order by t.typname, e.enumsortorder;

-- Migration 043 object state. Either all rows are true (already at 043) or all are
-- false (043 is pending); a mixture indicates partial/manual application and is STOP.
-- If all are false, the CLI dry-run must include 043 before 044.
select name, to_regclass('public.'||name) is not null as exists
from (values
  ('external_identity_link_challenges'), ('external_identity_links'),
  ('external_identity_link_audit'), ('lextrack_clearance_verifications'),
  ('lextrack_context_access_audit'), ('enquiry_calls')
) as expected(name);

-- Migration 044 is not rerunnable. Any existing lx_* public relation may indicate
-- a partial/earlier application or another schema owner; stop and investigate.
select n.nspname as schema_name, c.relname as existing_lextrack_relation, c.relkind
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and left(c.relname,3)='lx_'
  and c.relkind in ('r','p','v','m','S','f')
order by c.relname;

-- Any public lx_* function/routine indicates an earlier/partial LEX install.
select n.nspname as schema_name, p.proname as existing_lextrack_routine,
       pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and left(p.proname,3)='lx_'
order by p.proname;

-- Check LEX-named policies/triggers that can conflict even when their tables differ.
select schemaname, tablename, policyname
from pg_policies where left(policyname,3)='lx_'
order by schemaname, tablename, policyname;

select n.nspname as schema_name, c.relname as relation_name, t.tgname as existing_lextrack_trigger
from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
where not t.tgisinternal and left(t.tgname,3)='lx_'
order by n.nspname, c.relname, t.tgname;

-- These names are created/altered by 044 and must not already exist.
select n.nspname as schema_name, c.relname as relation_name, con.conname as conflicting_constraint
from pg_constraint con
join pg_class c on c.oid=con.conrelid
join pg_namespace n on n.oid=c.relnamespace
where con.conname in ('transactions_lextrack_context_unique','inquiries_lextrack_context_unique',
                      'lx_cases_marketplace_context_all_or_none','lx_cases_transaction_context_fk',
                      'lx_cases_inquiry_buyer_context_fk','lx_affil_case_transaction_context_fk',
                      'lx_affil_case_buyer_profile_fk','lextrack_clearance_case_fk');

-- The migration adjusts this bucket with ON CONFLICT DO UPDATE. Review any returned
-- row and confirm the change to private / 25 MiB / allowed MIME types is acceptable.
select id, public, file_size_limit, allowed_mime_types
from storage.buckets where id='lextrack-private';

-- Existing clearance rows cannot reference newly-created lx_cases. They are retained;
-- migration 044 adds their FK NOT VALID so they are not silently discarded or guessed.
select count(*) as existing_clearance_rows
from public.lextrack_clearance_verifications;

-- Confirm locally/remotely with the Supabase CLI before SQL execution:
-- supabase migration list --remote=<NON_PRODUCTION_PROJECT_REF>
-- Expected: the target's Affil history is reconciled through 043, or 043 is explicitly
-- identified as the only missing predecessor. Do not repair history by guessing.
