import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";
import test from "node:test";
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("context function uses explicit JWT bypass with mandatory handler authentication", () => {
 const config = read("supabase/config.toml");
 const section = config.match(/\[functions\.lextrack-legal-request-context\]([\s\S]*?)(?=\n\[|$)/)?.[1] ?? "";
 assert.match(section, /verify_jwt\s*=\s*false/);
 const fn = read("supabase/functions/lextrack-legal-request-context/index.ts");
 const contract = read("supabase/functions/_shared/lextrack-contract.ts");
 assert.match(fn, /verifyLextrackSharedBearer\(req\.headers\.get\("authorization"\),secret\)/);
 assert.match(contract, /expectedSecret\.length < 32/);
 assert.match(fn, /verifyLextrackLegalRequestAssertion\(/);
 assert.match(contract, /claims\.scope !== "legal_request:create"/);
 assert.match(contract, /claims\.iss !== "lextrack" \|\| claims\.aud !== "affil-homes"/);
 assert.match(contract, /claims\.exp as number\) <= now/);
});

test("normal inquiry cannot mint or self-attach a transaction; missing context fails closed", () => {
 const trigger = read("supabase/migrations/009_enquiries.sql");
 assert.match(trigger, /new\.transaction_id\s*:=\s*null/i);
 const fn = read("supabase/functions/lextrack-legal-request-context/index.ts");
 assert.match(fn, /!inq\.transaction_id\)return Response\.json\(\{error:"no_eligible_marketplace_transaction"\}/);
 assert.doesNotMatch(fn, /\.from\(["']transactions["']\)\.insert/);
});

test("Affil context matches existing transaction to inquiry and does not infer completion or seller", () => {
 const fn = read("supabase/functions/lextrack-legal-request-context/index.ts");
 assert.match(fn, /\.eq\("id",inq\.transaction_id\)\.eq\("listing_id",property\.id\)\.eq\("inquiry_id",inq\.id\)/);
 assert.match(fn, /seller:null/);
 assert.match(fn, /remittanceStatus:transaction\.status/);
 assert.doesNotMatch(fn, /purchaseCompletion\s*:\s*["']completed/);
});

test("shared backend migration uses canonical Affil identities and marketplace foreign keys", () => {
 const migration = read("supabase/migrations/044_lextrack_shared_backend.sql");
 assert.match(migration, /after insert or update of active_role, name on public\.profiles/i);
 assert.match(migration, /new\.active_role = 'viewer'::public\.user_role then 'buyer'/);
 assert.match(migration, /new\.active_role in \('agent'::public\.user_role, 'company'::public\.user_role\) then 'seller'/);
 assert.match(migration, /transactions_lextrack_context_unique unique \(id, listing_id, inquiry_id\)/);
 assert.match(migration, /inquiries_lextrack_context_unique unique \(id, listing_id, viewer_id\)/);
 assert.match(migration, /lx_cases_transaction_context_fk foreign key/);
 assert.match(migration, /lx_cases_inquiry_buyer_context_fk foreign key/);
 assert.match(migration, /where lp\.id=p_affil_user and lp\.account_type='buyer'/);
 assert.match(migration, /and ap\.active_role='viewer'::public\.user_role/);
 assert.match(migration, /'purchase_completion','not_asserted'/);
 assert.match(migration, /'seller_identity_status','unverified'/);
 assert.match(migration, /revoke all on function public\.lx_create_legal_request[\s\S]*?from public, anon, authenticated/i);
 assert.match(migration, /revoke all on public\.lx_properties[\s\S]*?service_role/i);
 assert.doesNotMatch(migration, /drop\s+(?:table|function)\s+(?:if exists\s+)?public\.(?:lx_properties|lx_create_legal_request)/i);
 assert.match(migration, /lextrack_clearance_case_fk foreign key \(case_id\)[\s\S]*?on delete restrict not valid/i);
 assert.equal([...migration.matchAll(/create or replace function public\.lx_create_affil_legal_request\(/gi)].length, 1, "only the shared-UUID request RPC should be installed");
});

test("migration prefix follows current Affil sequence and does not duplicate marketplace tables", () => {
 const migration = read("supabase/migrations/044_lextrack_shared_backend.sql");
 const affilMigrations = read("supabase/migrations/043_lextrack_integration_foundation.sql");
 assert.match(migration, /forward-only consolidation/i);
 assert.match(migration, /references public\.profiles\(id\)/);
 assert.match(migration, /references public\.properties\(id\)/);
 assert.match(migration, /references public\.transactions\(id/);
 assert.doesNotMatch(migration, /create table public\.(profiles|properties|inquiries|transactions)\s*\(/i);
 assert.match(affilMigrations, /create table public\.lextrack_clearance_verifications/);
});
test("My Property Verification returns chat users through shared auth and preserves inquiry references", () => {
 const page = read("client/app/(authenticated)/my-property-verification/page.tsx");
 const chat = read("client/components/enquiries/EnquiryThread.tsx");
 assert.match(chat, /my-property-verification\?propertyId=/);
 assert.match(page, /issue-lextrack-session/);
 assert.match(page, /affilEnquiryId=/);
 assert.match(page, /affilPropertyId=/);
 assert.match(page, /consent:true/);
 assert.match(page, /existing sale transaction/);
});

test("LEXTRACK case-context refresh requires shared bearer and ES256 read scope, then returns linked records only", () => {
 const fn = read("supabase/functions/lextrack-case-context/index.ts");
 const contract = read("supabase/functions/_shared/lextrack-contract.ts");
 const config = read("supabase/config.toml");
 assert.match(config, /\[functions\.lextrack-case-context\]\s+verify_jwt = false/);
 assert.match(fn, /verifyLextrackSharedBearer/);
 assert.match(fn, /verifyLextrackContextAssertion/);
 assert.match(contract, /claims\.scope !== "legal_context:read"/);
 assert.match(fn, /\.eq\("id", claims\.transactionId\)/);
 assert.match(fn, /inquiry\.viewer_id !== claims\.subject/);
 assert.match(fn, /inquiry\.transaction_id !== transaction\.id/);
 assert.match(fn, /seller: null/);
 assert.doesNotMatch(fn, /properties[\s\S]{0,300}owner_id/);
});

test("new case-context Edge Function and verifier source parse as TypeScript", () => {
 for (const path of [
  "supabase/functions/lextrack-case-context/index.ts",
  "supabase/functions/_shared/lextrack-contract.ts",
  "supabase/functions/_shared/lextrack-context-contract.test.ts",
 ]) {
  const output = ts.transpileModule(read(path), {
   compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
   reportDiagnostics: true,
  });
  assert.deepEqual(output.diagnostics || [], [], path);
 }
});
