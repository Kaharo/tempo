import { createHmac, randomBytes } from "node:crypto";

/**
 * X (Twitter) publishing: POST https://api.x.com/2/tweets with OAuth 1.0a user context
 * (the owner's own account: API key/secret + access token/secret from the X developer console).
 * Pricing note (2026, pay-per-use): a post with a link costs much more than a plain post — X posts carry no URL.
 */
export const X_ENV = ["X_API_KEY", "X_API_SECRET", "X_ACCESS_TOKEN", "X_ACCESS_SECRET"] as const;
const ENDPOINT = "https://api.x.com/2/tweets";

const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** OAuth 1.0a header (HMAC-SHA1). A JSON body is not part of the signature base. */
export function oauthHeader(method: string, url: string, keys: { key: string; secret: string; token: string; tokenSecret: string }, nonce = randomBytes(16).toString("hex"), ts = Math.floor(Date.now() / 1000).toString()) {
  const p: Record<string, string> = {
    oauth_consumer_key: keys.key, oauth_nonce: nonce, oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: ts, oauth_token: keys.token, oauth_version: "1.0",
  };
  const params = Object.keys(p).sort().map((k) => `${enc(k)}=${enc(p[k])}`).join("&");
  const base = [method.toUpperCase(), enc(url), enc(params)].join("&");
  const signature = createHmac("sha1", `${enc(keys.secret)}&${enc(keys.tokenSecret)}`).update(base).digest("base64");
  return "OAuth " + Object.entries({ ...p, oauth_signature: signature }).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${enc(k)}="${enc(v)}"`).join(", ");
}

export function xConfigured() {
  const missing = X_ENV.filter((e) => !process.env[e]);
  return { ok: missing.length === 0, missing };
}

export async function postToX(text: string): Promise<{ id: string; url: string }> {
  const keys = { key: process.env.X_API_KEY!, secret: process.env.X_API_SECRET!, token: process.env.X_ACCESS_TOKEN!, tokenSecret: process.env.X_ACCESS_SECRET! };
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { Authorization: oauthHeader("POST", ENDPOINT, keys), "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  const body = await res.json().catch(() => ({})) as { data?: { id?: string }; detail?: string; title?: string };
  if (!res.ok || !body.data?.id) throw new Error(`X API ${res.status}: ${body.detail ?? body.title ?? "no post id in response"}`);
  return { id: body.data.id, url: `https://x.com/i/web/status/${body.data.id}` };
}
