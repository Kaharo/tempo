import { afterEach, describe, expect, it, vi } from "vitest";
import { extractArticle, fetchArticle, isPublicHttpUrl, storedArticle } from "@/lib/sources/article";
import { sourceText } from "@/lib/agents/run";
import { PipelineConfig, loadPipelineDefaults } from "@/lib/config";

const para = (n: number) => `<p>Paragraph ${n}: agents removed 91 examples from a dataset, and the employees found out only a few weeks later, says the report.</p>`;
const page = (body: string, head = "") => `<!doctype html><html><head><title>Report</title>${head}</head><body><nav><a href="/">Home</a> <a href="/x">Subscribe now</a></nav><article><h1>Report</h1>${body}</article><footer>Cookie settings</footer></body></html>`;
const long = page(Array.from({ length: 12 }, (_, i) => para(i + 1)).join(""));
const opts = { userAgent: "TEMPO/0.1", timeoutMs: 1000, maxChars: 10_000 };

describe("article extraction", () => {
  it("keeps the paragraphs and drops navigation and footer", () => {
    const a = extractArticle(long, 10_000);
    expect(a.status).toBe("ok");
    expect(a.text).toContain("Paragraph 12: agents removed 91 examples");
    expect(a.text!.split("\n").length).toBeGreaterThanOrEqual(12);
    expect(a.text).not.toMatch(/Subscribe now|Cookie settings/);
  });
  it("cuts long pages and says so", () => {
    const a = extractArticle(long, 1000);
    expect(a.truncated).toBe(true);
    expect(a.text!.length).toBeLessThanOrEqual(1000);
  });
  it("does not pass teasers and paywalled pages off as full text", () => {
    expect(extractArticle(page(para(1)), 10_000)).toEqual({ status: "too_short", text: null });
    expect(extractArticle(long.replace("</head>", `<script type="application/ld+json">{"isAccessibleForFree": false}</script></head>`), 10_000).status).toBe("paywalled");
  });
});

describe("article fetching", () => {
  afterEach(() => vi.unstubAllGlobals());
  const html = (body: string) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });

  it("allows only public web addresses", () => {
    for (const u of ["http://localhost/a", "http://127.0.0.1/", "http://169.254.169.254/latest", "http://[::1]/", "https://db.internal/", "https://ex.com:8080/", "file:///etc/passwd", "http://2130706433/"]) expect(isPublicHttpUrl(u), u).toBe(false);
    expect(isPublicHttpUrl("https://metr.org/blog/x")).toBe(true);
  });
  it("follows redirects but re-checks every address", async () => {
    vi.stubGlobal("fetch", vi.fn(async (u: string) => {
      if (u.endsWith("/robots.txt")) return new Response("", { status: 404 });
      if (u === "https://a1.example.com/s") return new Response(null, { status: 302, headers: { location: "/full" } });
      if (u === "https://a1.example.com/evil") return new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } });
      return html(long);
    }));
    expect((await fetchArticle("https://a1.example.com/s", opts)).status).toBe("ok");
    expect((await fetchArticle("https://a1.example.com/evil", opts)).status).toBe("blocked");
  });
  it("respects robots.txt and reports errors instead of throwing", async () => {
    vi.stubGlobal("fetch", vi.fn(async (u: string) => u.endsWith("/robots.txt") ? new Response("User-agent: *\nDisallow: /private") : new Response("no", { status: 403 })));
    expect(await fetchArticle("https://b1.example.com/private/a", opts)).toMatchObject({ status: "blocked", error: "disallowed by robots.txt" });
    expect(await fetchArticle("https://b1.example.com/open", opts)).toMatchObject({ status: "failed", error: "HTTP 403" });
  });
});

describe("source text in the pack", () => {
  const at = "2026-12-27T00:00:00Z";
  it("uses the full text, or the excerpt with the reason", () => {
    expect(sourceText({ summary: "Teaser", raw: { article: { status: "ok", text: "One\nTwo", at } } })).toBe("Full text:\n      One\n      Two");
    expect(sourceText({ summary: "Teaser", raw: { article: { status: "paywalled", text: null, at } } })).toBe("Excerpt only (page not read: paywalled): Teaser");
    expect(sourceText({ summary: "Teaser", raw: null })).toBe("Excerpt only: Teaser");
    expect(storedArticle({ other: 1 })).toBeNull();
  });
  it("accepts settings saved before the articles block existed", () => {
    const { articles, ...old } = loadPipelineDefaults();
    expect(PipelineConfig.parse(old).articles).toEqual(articles);
  });
});
