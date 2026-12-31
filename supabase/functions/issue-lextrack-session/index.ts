import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigin = Deno.env.get("AFFIL_HOMES_APP_ORIGIN") ?? "";
const cors = (req: Request) => ({
  "Access-Control-Allow-Origin": req.headers.get("origin") === allowedOrigin ? allowedOrigin : "null",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const json = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });
const enc = new TextEncoder();
const b64url = (value: Uint8Array) => btoa(String.fromCharCode(...value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
const bytes = (value: string) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=")), (char) => char.charCodeAt(0));
const decode = (value: string) => JSON.parse(new TextDecoder().decode(bytes(value)));
const uuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

async function verifyLextrackNonce(token: string, secret: string) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("invalid_nonce");
  const header = decode(parts[0]);
  const claims = decode(parts[1]);
  if (header.alg !== "HS256" || header.typ !== "JWT" || claims.iss !== "lextrack" || claims.aud !== "affil-homes" || !uuid(claims.jti) || !Number.isInteger(claims.iat) || !Number.isInteger(claims.exp) || claims.exp <= Date.now() / 1000 || claims.exp - claims.iat > 180) throw new Error("invalid_nonce");
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  if (!await crypto.subtle.verify("HMAC", key, bytes(parts[2]), enc.encode(parts[0]+"."+parts[1]))) throw new Error("invalid_nonce");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);
  const auth = req.headers.get("Authorization");
  if (!auth) return json(req, { error: "unauthorized" }, 401);
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await client.auth.getUser();
  if (!user?.email || !user.email_confirmed_at) return json(req, { error: "verified_affil_account_required" }, 401);
  let body: { nonce?: string; consent?: boolean; nextPath?: string };
  try { body = await req.json(); } catch { return json(req, { error: "invalid_request" }, 400); }
  if (typeof body.nonce !== "string" || body.consent !== true) return json(req, { error: "explicit_identity_consent_required" }, 400);
  const exchangeToken = Deno.env.get("AFFIL_LEXTRACK_EXCHANGE_TOKEN") ?? "";
  const privateKeyB64 = Deno.env.get("LEXTRACK_AUTH_ASSERTION_PRIVATE_KEY_PKCS8_B64") ?? "";
  const keyId = Deno.env.get("LEXTRACK_AUTH_KEY_ID") ?? "";
  const exchangeEndpoint = Deno.env.get("LEXTRACK_EXCHANGE_ENDPOINT") ?? "";
  if (exchangeToken.length < 32 || !privateKeyB64 || !keyId || !exchangeEndpoint) return json(req, { error: "identity_exchange_not_configured" }, 503);
  try { await verifyLextrackNonce(body.nonce, exchangeToken); } catch { return json(req, { error: "invalid_lextrack_nonce" }, 401); }

  const { data: profile, error: profileError } = await client.from("profiles").select("active_role,name").eq("id", user.id).maybeSingle();
  if (profileError || !profile || !["viewer", "agent", "company"].includes(profile.active_role)) return json(req, { error: "affil_profile_unavailable" }, 403);
  const accountType = profile.active_role === "viewer" ? "buyer" : "seller";
  const now = Math.floor(Date.now() / 1000);
  let nextPath = "/app";
  if (typeof body.nextPath === "string" && body.nextPath.length <= 512) {
    try {
      const path = new URL(body.nextPath, "https://lextrack.invalid");
      const enquiryId = path.searchParams.get("affilEnquiryId") ?? "";
      const propertyId = path.searchParams.get("affilPropertyId") ?? "";
      const validUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
      if (path.origin === "https://lextrack.invalid" && path.pathname === "/app/requests" && validUuid(enquiryId) && validUuid(propertyId)) {
        nextPath = `/app/requests?affilEnquiryId=${encodeURIComponent(enquiryId)}&affilPropertyId=${encodeURIComponent(propertyId)}`;
      }
    } catch { /* Invalid return targets fall back to the LEXTRACK home. */ }
  }
  const claims = {
    iss: "affil-homes", aud: "lextrack", sub: user.id, jti: crypto.randomUUID(), nonce: body.nonce,
    iat: now, exp: now + 90, email: user.email, email_verified: true,
    display_name: typeof profile.name === "string" && profile.name.trim() ? profile.name.trim() : user.email.split("@")[0],
    account_type: accountType, consent: true, next_path: nextPath,
  };
  const protectedHeader = { alg: "ES256", typ: "JWT", kid: keyId };
  const signingInput = b64url(enc.encode(JSON.stringify(protectedHeader)))+"."+b64url(enc.encode(JSON.stringify(claims)));
  let privateKey: CryptoKey;
  try {
    privateKey = await crypto.subtle.importKey("pkcs8", bytes(privateKeyB64), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  } catch { return json(req, { error: "identity_signing_key_invalid" }, 503); }
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, enc.encode(signingInput)));
  const assertion = signingInput+"."+b64url(signature);
  try {
    const endpoint = new URL(exchangeEndpoint);
    if (endpoint.protocol !== "https:" && endpoint.hostname !== "localhost") throw new Error();
    const response = await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Affil-Integration-Token": exchangeToken },
      body: JSON.stringify({ assertion }), signal: AbortSignal.timeout(10_000),
    });
    const result = await response.json().catch(() => null);
    if (response.status === 409 && result?.error === "existing_lextrack_account_requires_explicit_link") return json(req, { error: result.error }, 409);
    if (!response.ok || typeof result?.callbackUrl !== "string") return json(req, { error: "lextrack_session_exchange_failed" }, 502);
    return json(req, { callbackUrl: result.callbackUrl });
  } catch {
    return json(req, { error: "lextrack_session_exchange_unavailable" }, 502);
  }
});