import { verifyLextrackContextAssertion } from "./lextrack-contract.ts";

const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

Deno.test("case-context verifier accepts only a signed, short-lived read scope", async () => {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  Deno.env.set("LEXTRACK_ES256_KEY_ID", "context-test-key");
  Deno.env.set("LEXTRACK_ES256_PUBLIC_JWK", JSON.stringify(jwk));
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: "lextrack", aud: "affil-homes", jti: "30000000-0000-4000-8000-000000000001",
    sub: "30000000-0000-4000-8000-000000000002", actor: "30000000-0000-4000-8000-000000000003",
    scope: "legal_context:read", case_id: "30000000-0000-4000-8000-000000000004",
    transaction_id: "30000000-0000-4000-8000-000000000005", property_id: "30000000-0000-4000-8000-000000000006",
    iat: now, exp: now + 60,
  };
  const mint = async (changes: Record<string, unknown> = {}) => {
    const header = encode({ alg: "ES256", typ: "JWT", kid: "context-test-key" });
    const body = encode({ ...claims, ...changes });
    const input = header + "." + body;
    const signature = new Uint8Array(await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" }, pair.privateKey, new TextEncoder().encode(input),
    ));
    return input + "." + btoa(String.fromCharCode(...signature)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  };
  const valid = await verifyLextrackContextAssertion(await mint());
  if (valid.scope !== "legal_context:read" || valid.transactionId !== claims.transaction_id) {
    throw new Error("valid context assertion was not accepted");
  }
  for (const changes of [{ scope: "legal_request:create" }, { aud: "wrong-audience" }, { exp: now - 1 }]) {
    let rejected = false;
    try { await verifyLextrackContextAssertion(await mint(changes)); } catch { rejected = true; }
    if (!rejected) throw new Error("invalid context assertion was accepted");
  }
});
