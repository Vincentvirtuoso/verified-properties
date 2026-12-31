import { verifyLextrackClearanceAssertion, verifyLextrackLegalRequestAssertion, verifyLextrackSharedBearer } from "./lextrack-contract.ts";

const enc = (value: unknown) => btoa(JSON.stringify(value)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const ids = { propertyId: "10000000-0000-4000-8000-000000000001", buyerId: "10000000-0000-4000-8000-000000000002", sellerId: "10000000-0000-4000-8000-000000000003", transactionId: "10000000-0000-4000-8000-000000000004", caseId: "10000000-0000-4000-8000-000000000005", decisionId: "10000000-0000-4000-8000-000000000006" };
async function fixture(overrides: Record<string, unknown> = {}) {
 const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
 const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
 Deno.env.set("LEXTRACK_ES256_KEY_ID", "test-key"); Deno.env.set("LEXTRACK_ES256_PUBLIC_JWK", JSON.stringify(jwk));
 const now = Math.floor(Date.now() / 1000);
 const claims: Record<string, unknown> = { iss: "lextrack", aud: "affil-homes", jti: "10000000-0000-4000-8000-000000000007", property_id: ids.propertyId, buyer_id: ids.buyerId, seller_id: ids.sellerId, transaction_id: ids.transactionId, case_id: ids.caseId, decision_id: ids.decisionId, decision_version: 1, decision: "approved", iat: now, exp: now + 120, issued_at: new Date((now - 86_400) * 1000).toISOString(), clearance_expires_at: null, audit_reference: "test-audit-reference", ...overrides };
 const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(claims)));
 claims.payload_hash = [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
 const head = enc({ alg: "ES256", typ: "JWT", kid: "test-key" }); const body = enc(claims); const input = `${head}.${body}`;
 const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, new TextEncoder().encode(input)));
 const token = `${input}.${btoa(String.fromCharCode(...signature)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_")}`;
 return { token, expected: { ...ids }, pair, head, body, signature };
}

Deno.test("clearance verifier accepts valid signed assertion and exact tuple", async () => {
 const f = await fixture(); const result = await verifyLextrackClearanceAssertion(f.token, f.expected);
 if (result.decision !== "approved" || result.assertionId !== "10000000-0000-4000-8000-000000000007") throw new Error("verified fields were not returned");
});
Deno.test("clearance verifier rejects tuple mismatch, invalid decision, stale token, and payload tampering", async () => {
 const f = await fixture();
 let tupleRejected = false; try { await verifyLextrackClearanceAssertion(f.token, { ...f.expected, sellerId: f.expected.buyerId }); } catch { tupleRejected = true; } if (!tupleRejected) throw new Error("mismatched seller accepted");
 const badDecision = await fixture({ decision: "conditionally_approved" }); let decisionRejected = false; try { await verifyLextrackClearanceAssertion(badDecision.token, badDecision.expected); } catch { decisionRejected = true; } if (!decisionRejected) throw new Error("unsupported decision accepted");
 const expired = await fixture({ iat: Math.floor(Date.now() / 1000) - 400, exp: Math.floor(Date.now() / 1000) - 100, issued_at: new Date((Math.floor(Date.now() / 1000) - 400) * 1000).toISOString() }); let expiryRejected = false; try { await verifyLextrackClearanceAssertion(expired.token, expired.expected); } catch { expiryRejected = true; } if (!expiryRejected) throw new Error("expired assertion accepted");
 const tamperedClaims = JSON.parse(atob(f.body.replace(/-/g, "+").replace(/_/g, "/"))); tamperedClaims.decision_version = 2;
 const changedBody = enc(tamperedClaims); const signed = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, f.pair.privateKey, new TextEncoder().encode(`${f.head}.${changedBody}`));
 // A valid signature over changed claims still fails because payload_hash covers the original decision/version.
 const changedToken = `${f.head}.${changedBody}.${btoa(String.fromCharCode(...new Uint8Array(signed))).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_")}`;
 let hashRejected = false; try { await verifyLextrackClearanceAssertion(changedToken, f.expected); } catch { hashRejected = true; } if (!hashRejected) throw new Error("tampered payload hash accepted");
});





Deno.test("shared bearer and legal request JWT reject unauthorized or incorrectly scoped requests", async () => {
 const secret = "0123456789abcdef0123456789abcdef";
 if (!verifyLextrackSharedBearer(`Bearer ${secret}`, secret)) throw new Error("valid shared bearer rejected");
 if (verifyLextrackSharedBearer("Bearer wrong", secret) || verifyLextrackSharedBearer(secret, secret) || verifyLextrackSharedBearer(`Bearer ${secret}`, "short")) throw new Error("unauthorized bearer accepted");
 const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
 const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey); Deno.env.set("LEXTRACK_ES256_KEY_ID", "request-test-key"); Deno.env.set("LEXTRACK_ES256_PUBLIC_JWK", JSON.stringify(jwk));
 const now = Math.floor(Date.now() / 1000); const requestIds = { jti: "20000000-0000-4000-8000-000000000001", sub: "20000000-0000-4000-8000-000000000002", affil_user_id: "20000000-0000-4000-8000-000000000003", enquiry_id: "20000000-0000-4000-8000-000000000004", property_id: "20000000-0000-4000-8000-000000000005" };
 const mint = async (changes: Record<string, unknown> = {}) => { const head = enc({ alg: "ES256", typ: "JWT", kid: "request-test-key" }); const body = enc({ iss: "lextrack", aud: "affil-homes", scope: "legal_request:create", ...requestIds, iat: now, exp: now + 60, ...changes }); const input = `${head}.${body}`; const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, new TextEncoder().encode(input))); return `${input}.${btoa(String.fromCharCode(...sig)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_")}`; };
 const valid = await verifyLextrackLegalRequestAssertion(await mint()); if (valid.enquiryId !== requestIds.enquiry_id) throw new Error("valid request assertion did not verify");
 for (const changes of [{ scope: "legal_context:read" }, { aud: "wrong-audience" }, { exp: now - 1 }]) { let rejected = false; try { await verifyLextrackLegalRequestAssertion(await mint(changes)); } catch { rejected = true; } if (!rejected) throw new Error("invalid request assertion accepted"); }
 let signatureRejected = false; try { const token = await mint(); const parts = token.split("."); await verifyLextrackLegalRequestAssertion(`${parts[0]}.${parts[1]}.${enc("bad-signature")}`); } catch { signatureRejected = true; } if (!signatureRejected) throw new Error("invalid request signature accepted");
});

