import { Readability } from "@mozilla/readability";
import { eq } from "drizzle-orm";
import { parseHTML } from "linkedom";
import { db, schema } from "@/db/client";
import { stripHtml } from "@/lib/pipeline/normalize";
import { robotsAllows } from "./robots";

/**
 * Full text of an article page. Feeds usually carry only a teaser; editors need the page itself for figures and names.
 * Stored in `source_items.raw.article`, so the page is fetched once and the fact-checker sees the same text as the editor.
 */
export type ArticleText = { status: "ok" | "blocked" | "paywalled" | "too_short" | "failed"; text: string | null; truncated?: boolean; error?: string; at: string };
export type ArticleOptions = { userAgent: string; timeoutMs: number; maxChars: number };

const MIN_CHARS = 400;
const MAX_BYTES = 3_000_000;
const MAX_REDIRECTS = 4;
const RETRY_AFTER_MS = 60 * 60_000;

export const storedArticle = (raw: unknown): ArticleText | null => {
  const a = (raw as { article?: ArticleText } | null)?.article;
  return a && typeof a.status === "string" ? a : null;
};

/** Links come from third-party feeds: only public web hosts on default ports may be fetched from the server. */
export function isPublicHttpUrl(url: string): boolean {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol) || u.port || u.username || u.password) return false;
    const h = u.hostname.toLowerCase().replace(/\.$/, "");
    return h.includes(".") && !/^[\d.]+$/.test(h) && !h.startsWith("[") && !/(^|\.)(localhost|local|internal|lan|home|arpa)$/.test(h);
  } catch { return false; }
}

/** Main text of an HTML page, one paragraph per line. Pure function — unit tested. */
export function extractArticle(html: string, maxChars: number): Pick<ArticleText, "status" | "text" | "truncated"> {
  const { document } = parseHTML(html);
  const paywalled = [...document.querySelectorAll('script[type="application/ld+json"]')]
    .some((s) => /"isAccessibleForFree"\s*:\s*"?false/i.test(s.textContent ?? ""));
  const content = new Readability(document as unknown as Document).parse()?.content ?? "";
  const text = content.replace(/\s+/g, " ").replace(/<\/(p|h[1-6]|li|blockquote|tr|div|pre)>|<br\s*\/?>/gi, "\n")
    .split("\n").map((l) => stripHtml(l, Infinity)).filter(Boolean).join("\n");
  if (paywalled) return { status: "paywalled", text: null };
  if (text.length < MIN_CHARS) return { status: "too_short", text: null };
  return text.length > maxChars
    ? { status: "ok", text: text.slice(0, maxChars).replace(/\s+\S*$/, ""), truncated: true }
    : { status: "ok", text };
}

async function readLimited(res: Response): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = res.body!.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    size += r.value.length;
    if (size > MAX_BYTES) { await reader.cancel(); throw new Error("page too large"); }
    chunks.push(r.value);
  }
  const buf = Buffer.concat(chunks);
  const charset = (res.headers.get("content-type") ?? "").match(/charset=["']?([\w-]+)/i)?.[1]
    ?? buf.subarray(0, 2048).toString("latin1").match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? "utf-8";
  try { return new TextDecoder(charset).decode(buf); } catch { return new TextDecoder().decode(buf); }
}

export async function fetchArticle(url: string, o: ArticleOptions): Promise<ArticleText> {
  const at = new Date().toISOString();
  try {
    const signal = AbortSignal.timeout(o.timeoutMs);
    let target = url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isPublicHttpUrl(target)) return { status: "blocked", text: null, error: "not a public web address", at };
      if (!(await robotsAllows(target, o.userAgent, o.timeoutMs))) return { status: "blocked", text: null, error: "disallowed by robots.txt", at };
      const res = await fetch(target, { headers: { "user-agent": o.userAgent, accept: "text/html,application/xhtml+xml" }, signal, redirect: "manual" });
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) { await res.body?.cancel(); target = new URL(location, target).toString(); continue; }
      if (!res.ok || !res.body) return { status: "failed", text: null, error: `HTTP ${res.status}`, at };
      const type = res.headers.get("content-type") ?? "";
      if (!/html/i.test(type)) { await res.body.cancel(); return { status: "failed", text: null, error: `not HTML (${type.slice(0, 60)})`, at }; }
      return { ...extractArticle(await readLimited(res), o.maxChars), at };
    }
    return { status: "failed", text: null, error: "too many redirects", at };
  } catch (e) {
    return { status: "failed", text: null, error: (e as Error).message.slice(0, 200), at };
  }
}

type Item = Pick<typeof schema.sourceItems.$inferSelect, "id" | "url" | "raw">;

/** Loads and stores the full text of the given items; a page that cannot be read leaves the item with its excerpt. */
export async function attachArticles(items: Item[], o: ArticleOptions): Promise<void> {
  const queue = items.filter((i) => {
    const a = storedArticle(i.raw);
    return !a || (a.status === "failed" && Date.now() - Date.parse(a.at) > RETRY_AFTER_MS);
  });
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let i = queue.shift(); i; i = queue.shift()) {
      const raw = { ...(i.raw as Record<string, unknown> | null), article: await fetchArticle(i.url, o) };
      await db.update(schema.sourceItems).set({ raw }).where(eq(schema.sourceItems.id, i.id));
      i.raw = raw;
    }
  }));
}
