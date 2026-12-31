import { createClient } from "npm:@supabase/supabase-js@2";
import { verifyLextrackContextAssertion, verifyLextrackSharedBearer } from "../_shared/lextrack-contract.ts";

const stateCodes: Record<string, string> = {
  abia: "AB", adamawa: "AD", "akwa ibom": "AK", anambra: "AN", bauchi: "BA",
  bayelsa: "BY", benue: "BE", borno: "BO", "cross river": "CR", delta: "DE",
  ebonyi: "EB", edo: "ED", ekiti: "EK", enugu: "EN",
  "federal capital territory": "FC", "fct - abuja": "FC", fct: "FC", abuja: "FC",
  gombe: "GO", imo: "IM", jigawa: "JI", kaduna: "KD", kano: "KN", katsina: "KT",
  kebbi: "KE", kogi: "KO", kwara: "KW", lagos: "LA", nasarawa: "NA",
  nassarawa: "NA", niger: "NI", ogun: "OG", ondo: "ON", osun: "OS", oyo: "OY",
  plateau: "PL", rivers: "RI", sokoto: "SO", taraba: "TA", yobe: "YO", zamfara: "ZA",
};
const uuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const stateCode = (value: string) => {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, " ");
  return stateCodes[normalized] ?? (/^(AB|AD|AK|AN|BA|BY|BE|BO|CR|DE|EB|ED|EK|EN|FC|GO|IM|JI|KD|KN|KT|KE|KO|KW|LA|NA|NI|OG|ON|OS|OY|PL|RI|SO|TA|YO|ZA)$/.test(value.trim().toUpperCase()) ? value.trim().toUpperCase() : null);
};
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
  if (!verifyLextrackSharedBearer(req.headers.get("authorization"), Deno.env.get("AFFIL_LEXTRACK_EXCHANGE_TOKEN") ?? "")) {
    return reply({ error: "unauthorized" }, 401);
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ error: "invalid_request" }, 400); }
  if (body.contractVersion !== 1 || body.operation !== "get_legal_context"
      || !uuid(body.caseId) || !uuid(body.transactionId) || !uuid(body.propertyId)
      || !uuid(body.correlationId)) return reply({ error: "invalid_request" }, 400);

  let claims;
  try { claims = await verifyLextrackContextAssertion(req.headers.get("x-lextrack-assertion")); }
  catch { return reply({ error: "invalid_assertion" }, 401); }
  if (claims.caseId !== body.caseId || claims.transactionId !== body.transactionId || claims.propertyId !== body.propertyId) {
    return reply({ error: "assertion_reference_mismatch" }, 409);
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const transactionResult = await admin.from("transactions")
    .select("id,listing_id,inquiry_id,status,updated_at")
    .eq("id", claims.transactionId).maybeSingle();
  if (transactionResult.error) return reply({ error: "transaction_lookup_failed" }, 503);
  const transaction = transactionResult.data;
  if (!transaction || transaction.listing_id !== claims.propertyId) return reply({ error: "transaction_context_not_found" }, 409);

  const inquiryResult = await admin.from("inquiries")
    .select("id,listing_id,viewer_id,assigned_cs_agent,status,transaction_id")
    .eq("id", transaction.inquiry_id).maybeSingle();
  if (inquiryResult.error) return reply({ error: "inquiry_lookup_failed" }, 503);
  const inquiry = inquiryResult.data;
  if (!inquiry || inquiry.listing_id !== claims.propertyId || inquiry.transaction_id !== transaction.id
      || inquiry.viewer_id !== claims.subject) return reply({ error: "buyer_transaction_context_mismatch" }, 409);

  const propertyResult = await admin.from("properties")
    .select("id,listing_purpose,status,address,state,country,updated_at")
    .eq("id", claims.propertyId).maybeSingle();
  if (propertyResult.error) return reply({ error: "property_lookup_failed" }, 503);
  const property = propertyResult.data;
  const mappedState = property?.state ? stateCode(property.state) : null;
  if (!property || property.listing_purpose !== "sale" || !["active", "sold"].includes(property.status)
      || property.country?.toLowerCase() !== "nigeria" || !mappedState) {
    return reply({ error: "sale_property_context_unavailable" }, 409);
  }

  const buyerResult = await admin.from("profiles").select("id,name").eq("id", claims.subject).maybeSingle();
  if (buyerResult.error) return reply({ error: "buyer_profile_lookup_failed" }, 503);
  if (!buyerResult.data) return reply({ error: "buyer_profile_unavailable" }, 409);
  if (!["pending_remittance", "remittance_received", "disputed"].includes(transaction.status)) {
    return reply({ error: "unsupported_transaction_status" }, 409);
  }

  const { error: auditError } = await admin.from("lextrack_context_access_audit").insert({
    requester_id: null,
    external_link_id: null,
    property_id: property.id,
    transaction_id: transaction.id,
    outcome: "allowed",
    request_id: body.correlationId,
  });
  if (auditError) return reply({ error: "context_audit_unavailable" }, 503);

  return reply({
    property: { id: property.id, listingPurpose: "sale", status: property.status, address: property.address, stateCode: mappedState },
    enquiry: { id: inquiry.id, viewerUserId: inquiry.viewer_id, assignedCsAgentUserId: inquiry.assigned_cs_agent, status: inquiry.status },
    buyer: { id: buyerResult.data.id, displayName: buyerResult.data.name },
    seller: null,
    transaction: { id: transaction.id, propertyId: transaction.listing_id, enquiryId: transaction.inquiry_id, remittanceStatus: transaction.status },
    sourceVersion: transaction.updated_at,
    fetchedAt: new Date().toISOString(),
  });
});
