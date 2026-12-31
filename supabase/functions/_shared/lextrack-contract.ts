export type LextrackIdentityAssertion = { issuer: "lextrack"; audience: "affil-homes"; subject: string; assertionId: string; challenge: string; challengeId: string; };
export type LextrackClearanceAssertion = { issuer: string; audience: string; assertionId: string; propertyId: string; buyerId: string; sellerId: string; transactionId: string; caseId: string; decisionId: string; decisionVersion: number; decision: "approved" | "denied" | "pending" | "revoked"; issuedAt: string; expiresAt: string | null; auditReference: string; payloadHash: string; };
export class LextrackContractUnavailable extends Error { constructor() { super("LEXTRACK signed assertion contract is not configured"); this.name = "LextrackContractUnavailable"; } }
const decode = (value: string) => { const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "="); return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0)); };
const parse = <T>(value: string): T => JSON.parse(new TextDecoder().decode(decode(value))) as T;
const uuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export type LextrackLegalRequestAssertion = { issuer: "lextrack"; audience: "affil-homes"; assertionId: string; subject: string; scope: "legal_request:create"; affilUserId: string; enquiryId: string; propertyId: string; issuedAt: number; expiresAt: number };
export type LextrackContextAssertion = { issuer: "lextrack"; audience: "affil-homes"; assertionId: string; subject: string; actor: string; scope: "legal_context:read"; caseId: string; transactionId: string; propertyId: string; issuedAt: number; expiresAt: number };
export function verifyLextrackSharedBearer(header: string | null, expectedSecret: string): boolean {
 if (!header || !/^Bearer\s+/i.test(header)) return false;
 const supplied = header.replace(/^Bearer\s+/i, "");
 if (expectedSecret.length < 32 || supplied.length !== expectedSecret.length) return false;
 let diff = 0; for (let i = 0; i < expectedSecret.length; i++) diff |= expectedSecret.charCodeAt(i) ^ supplied.charCodeAt(i);
 return diff === 0;
}
export async function verifyLextrackLegalRequestAssertion(assertion: unknown): Promise<LextrackLegalRequestAssertion> {
 if (typeof assertion !== "string" || assertion.length > 8192) throw new Error("invalid_assertion");
 const parts = assertion.split("."); if (parts.length !== 3 || parts.some((part) => !part)) throw new Error("invalid_assertion");
 let header: { alg?: string; typ?: string; kid?: string }; let claims: Record<string, unknown>;
 try { header = parse(parts[0]); claims = parse(parts[1]); } catch { throw new Error("invalid_assertion"); }
 const kid = Deno.env.get("LEXTRACK_ES256_KEY_ID") ?? ""; let jwk: JsonWebKey;
 try { jwk = JSON.parse(Deno.env.get("LEXTRACK_ES256_PUBLIC_JWK") ?? "{}"); } catch { throw new Error("assertion_key_unavailable"); }
 if (header.alg !== "ES256" || header.typ !== "JWT" || !kid || header.kid !== kid || jwk.kty !== "EC" || jwk.crv !== "P-256" || typeof jwk.x !== "string" || typeof jwk.y !== "string") throw new Error("assertion_key_unavailable");
 let valid = false; try { const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]); valid = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, decode(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`)); } catch { throw new Error("invalid_signature"); }
 if (!valid) throw new Error("invalid_signature");
 const now = Math.floor(Date.now() / 1000);
 if (claims.iss !== "lextrack" || claims.aud !== "affil-homes" || claims.scope !== "legal_request:create" || !uuid(claims.jti) || !uuid(claims.sub) || !uuid(claims.affil_user_id) || !uuid(claims.enquiry_id) || !uuid(claims.property_id) || !Number.isInteger(claims.iat) || !Number.isInteger(claims.exp) || (claims.iat as number) > now + 30 || (claims.exp as number) <= now || (claims.exp as number) <= (claims.iat as number) || (claims.exp as number) - (claims.iat as number) > 90) throw new Error("invalid_claims");
 return { issuer: "lextrack", audience: "affil-homes", assertionId: claims.jti as string, subject: claims.sub as string, scope: "legal_request:create", affilUserId: claims.affil_user_id as string, enquiryId: claims.enquiry_id as string, propertyId: claims.property_id as string, issuedAt: claims.iat as number, expiresAt: claims.exp as number };
}
export async function verifyLextrackContextAssertion(assertion: unknown): Promise<LextrackContextAssertion> {
 if (typeof assertion !== "string" || assertion.length > 8192) throw new Error("invalid_assertion");
 const parts = assertion.split("."); if (parts.length !== 3 || parts.some((part) => !part)) throw new Error("invalid_assertion");
 let header: { alg?: string; typ?: string; kid?: string }; let claims: Record<string, unknown>;
 try { header = parse(parts[0]); claims = parse(parts[1]); } catch { throw new Error("invalid_assertion"); }
 const keyId = Deno.env.get("LEXTRACK_ES256_KEY_ID") ?? ""; let jwk: JsonWebKey;
 try { jwk = JSON.parse(Deno.env.get("LEXTRACK_ES256_PUBLIC_JWK") ?? "{}"); } catch { throw new LextrackContractUnavailable(); }
 if (header.alg !== "ES256" || header.typ !== "JWT" || !keyId || header.kid !== keyId || jwk.kty !== "EC" || jwk.crv !== "P-256" || typeof jwk.x !== "string" || typeof jwk.y !== "string") throw new LextrackContractUnavailable();
 let valid = false;
 try { const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]); valid = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, decode(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1])); } catch { throw new Error("invalid_signature"); }
 if (!valid) throw new Error("invalid_signature");
 const now = Math.floor(Date.now() / 1000);
 if (claims.iss !== "lextrack" || claims.aud !== "affil-homes" || claims.scope !== "legal_context:read"
     || !uuid(claims.sub) || !uuid(claims.actor) || !uuid(claims.jti) || !uuid(claims.case_id)
     || !uuid(claims.transaction_id) || !uuid(claims.property_id)
     || !Number.isInteger(claims.iat) || !Number.isInteger(claims.exp)
     || (claims.iat as number) > now + 30 || (claims.exp as number) <= now
     || (claims.exp as number) <= (claims.iat as number) || (claims.exp as number) - (claims.iat as number) > 90) {
   throw new Error("invalid_context_claims");
 }
 return { issuer: "lextrack", audience: "affil-homes", assertionId: claims.jti as string, subject: claims.sub as string, actor: claims.actor as string, scope: "legal_context:read", caseId: claims.case_id as string, transactionId: claims.transaction_id as string, propertyId: claims.property_id as string, issuedAt: claims.iat as number, expiresAt: claims.exp as number };
}
export async function verifyLextrackIdentityAssertion(assertion: unknown, expected: { challenge: string; challengeId: string }): Promise<LextrackIdentityAssertion> {
 if (typeof assertion !== "string" || assertion.length > 8192) throw new Error("invalid_assertion");
 const parts = assertion.split("."); if (parts.length !== 3 || parts.some((part) => !part)) throw new Error("invalid_assertion");
 let header: { alg?: string; typ?: string; kid?: string }; let claims: { iss?: string; aud?: string; sub?: string; jti?: string; challenge?: string; challenge_id?: string; iat?: number; exp?: number };
 try { header = parse(parts[0]); claims = parse(parts[1]); } catch { throw new Error("invalid_assertion"); }
 const keyId = Deno.env.get("LEXTRACK_ES256_KEY_ID") ?? ""; let publicJwk: JsonWebKey;
 try { publicJwk = JSON.parse(Deno.env.get("LEXTRACK_ES256_PUBLIC_JWK") ?? "{}"); } catch { throw new LextrackContractUnavailable(); }
 if (header.alg !== "ES256" || header.typ !== "JWT" || !keyId || header.kid !== keyId || publicJwk.kty !== "EC" || publicJwk.crv !== "P-256" || typeof publicJwk.x !== "string" || typeof publicJwk.y !== "string") throw new LextrackContractUnavailable();
 let valid = false; try { const key = await crypto.subtle.importKey("jwk", publicJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]); valid = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, decode(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`)); } catch { throw new Error("invalid_assertion_signature"); }
 if (!valid) throw new Error("invalid_assertion_signature");
 const now = Math.floor(Date.now() / 1000);
 if (claims.iss !== "lextrack" || claims.aud !== "affil-homes" || !uuid(claims.sub) || !uuid(claims.jti) || claims.challenge !== expected.challenge || claims.challenge_id !== expected.challengeId || !Number.isInteger(claims.iat) || !Number.isInteger(claims.exp) || claims.iat! > now + 30 || claims.exp! <= now || claims.exp! - claims.iat! > 300 || claims.exp! <= claims.iat!) throw new Error("invalid_assertion_claims");
 return { issuer: "lextrack", audience: "affil-homes", subject: claims.sub!, assertionId: claims.jti!, challenge: claims.challenge!, challengeId: claims.challenge_id! };
}
export async function verifyLextrackClearanceAssertion(assertion: unknown, expected: { propertyId: string; buyerId: string; sellerId: string; transactionId: string; caseId: string }): Promise<LextrackClearanceAssertion> {
 if (typeof assertion !== "string" || assertion.length > 8192) throw new Error("invalid_clearance_assertion");
 const parts = assertion.split("."); if (parts.length !== 3 || parts.some((part) => !part)) throw new Error("invalid_clearance_assertion");
 let header: { alg?: string; typ?: string; kid?: string };
 let claims: Record<string, unknown>;
 try { header = parse(parts[0]); claims = parse(parts[1]); } catch { throw new Error("invalid_clearance_assertion"); }
 const keyId = Deno.env.get("LEXTRACK_ES256_KEY_ID") ?? "";
 let publicJwk: JsonWebKey;
 try { publicJwk = JSON.parse(Deno.env.get("LEXTRACK_ES256_PUBLIC_JWK") ?? "{}"); } catch { throw new LextrackContractUnavailable(); }
 if (header.alg !== "ES256" || header.typ !== "JWT" || !keyId || header.kid !== keyId || publicJwk.kty !== "EC" || publicJwk.crv !== "P-256" || typeof publicJwk.x !== "string" || typeof publicJwk.y !== "string") throw new LextrackContractUnavailable();
 let valid = false;
 try { const key = await crypto.subtle.importKey("jwk", publicJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]); valid = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, decode(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`)); } catch { throw new Error("invalid_clearance_signature"); }
 if (!valid) throw new Error("invalid_clearance_signature");
 const now = Math.floor(Date.now() / 1000);
 const ids: Record<string, string> = { property_id: expected.propertyId, buyer_id: expected.buyerId, seller_id: expected.sellerId, transaction_id: expected.transactionId, case_id: expected.caseId };
 for (const [claim, value] of Object.entries(ids)) if (!uuid(claims[claim]) || claims[claim]!.toLowerCase() !== value.toLowerCase()) throw new Error("clearance_reference_mismatch");
 if (claims.iss !== "lextrack" || claims.aud !== "affil-homes" || !uuid(claims.jti) || !uuid(claims.decision_id) || !Number.isInteger(claims.decision_version) || (claims.decision_version as number) < 1 || !["approved", "denied", "pending", "revoked"].includes(String(claims.decision)) || typeof claims.audit_reference !== "string" || !claims.audit_reference || !/^[a-f0-9]{64}$/i.test(String(claims.payload_hash))) throw new Error("invalid_clearance_claims");
 if (!Number.isInteger(claims.iat) || !Number.isInteger(claims.exp) || (claims.iat as number) > now + 30 || (claims.exp as number) <= now || (claims.exp as number) <= (claims.iat as number) || (claims.exp as number) - (claims.iat as number) > 300 || typeof claims.issued_at !== "string" || !Number.isFinite(Date.parse(claims.issued_at)) || Date.parse(claims.issued_at) > Date.now() + 30_000 || !Object.hasOwn(claims, "clearance_expires_at") || (claims.clearance_expires_at != null && (typeof claims.clearance_expires_at !== "string" || !Number.isFinite(Date.parse(claims.clearance_expires_at)) || Date.parse(claims.clearance_expires_at) <= Date.now()))) throw new Error("invalid_clearance_validity");
 const unsigned = { ...claims }; delete unsigned.payload_hash;
 const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(unsigned)));
 const hash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
 if (hash !== claims.payload_hash) throw new Error("invalid_clearance_hash");
 return { issuer: "lextrack", audience: "affil-homes", assertionId: claims.jti as string, propertyId: claims.property_id as string, buyerId: claims.buyer_id as string, sellerId: claims.seller_id as string, transactionId: claims.transaction_id as string, caseId: claims.case_id as string, decisionId: claims.decision_id as string, decisionVersion: claims.decision_version as number, decision: claims.decision as LextrackClearanceAssertion["decision"], issuedAt: claims.issued_at as string, expiresAt: claims.clearance_expires_at as string | null, auditReference: claims.audit_reference as string, payloadHash: claims.payload_hash as string };
}
