import { createHash } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { estimateCost, resolveModel } from "@/lib/ai/registry";
import { extractJson } from "@/lib/agents/output";
import { log } from "@/lib/log";
import { AGENT_KICKER } from "@/lib/home";
import { AGENT_ORDER, listAgentIds, loadAgent, refreshAgentOverrides, type AgentConfig } from "@/lib/agents/config";
import { CHANNELS, PROFILES, assembleLinkedIn, buildPrompt, checkLinkedInParts, checkPost, cleanImage, signature, templatePost, type Channel, type DraftSource, type ImageSpec, type LinkedInParts, type Learning } from "./channels";

export type Generation = {
  mode: "model" | "template";
  agentId?: string; auto?: boolean;
  provider?: string; model?: string; promptHash?: string;
  inputTokens?: number | null; outputTokens?: number | null; costUsd?: number | null;
  /** Number of owner edits and published posts the prompt learned from. */
  learnedFrom?: { edits: number; published: number };
  /** Legacy (v0.2): optional owner note. */
  authorNote?: string;
  warnings: string[]; image: ImageSpec;
};

// Defaults when no TEMPO_MODEL_PROVIDER override is set; same resolution as the N4U[42] editors.
// LinkedIn is the bilingual post of the day; its language column is "en-ru".
const DEFAULT_PROVIDER = process.env.AIMOS_MODEL_PROVIDER ?? "anthropic";
const DEFAULT_MODEL = process.env.AIMOS_MODEL ?? "claude-sonnet-5-5";
const EDITS_IN_PROMPT = 6;
const PUBLISHED_IN_PROMPT = 3;
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + "…" : s);
const stripSignature = (t: string) => t.replace(/\n*prepared by [A-Z]+[^\n]*$/i, "").trim();

export async function articleSource(articleId: string): Promise<(DraftSource & { agentId: string }) | null> {
  const a = await db.query.articles.findFirst({ where: eq(schema.articles.id, articleId) });
  if (!a) return null;
  await refreshAgentOverrides();
  const brief = listAgentIds().includes(a.agentId) ? loadAgent(a.agentId).config.publishing.brief : "";
  return {
    agentId: a.agentId, editorBrief: brief || undefined,
    headline: a.headline, dek: a.dek, body: a.body.map((b) => b.text), facts: a.facts, interpretation: a.interpretation, uncertainties: a.uncertainties,
    citations: a.citations.map((c) => ({ ref: c.ref, publisher: c.publisher, title: c.title, url: c.url, publishedAt: c.publishedAt })),
    editor: a.agentId.toUpperCase(), section: AGENT_KICKER[a.agentId] ?? a.section, editionDate: a.editionDate,
  };
}

/** What the writer learns from: the owner's latest edits and his published posts on this channel. */
export async function learning(channel: Channel): Promise<Learning> {
  const edits = await db.select({ before: schema.voiceEdits.before, after: schema.voiceEdits.after }).from(schema.voiceEdits)
    .where(eq(schema.voiceEdits.channel, channel)).orderBy(desc(schema.voiceEdits.createdAt)).limit(EDITS_IN_PROMPT);
  const pub = await db.select({ body: schema.publicationDrafts.body }).from(schema.publicationDrafts)
    .where(and(eq(schema.publicationDrafts.channel, channel), eq(schema.publicationDrafts.status, "published")))
    .orderBy(desc(schema.publicationDrafts.updatedAt)).limit(PUBLISHED_IN_PROMPT);
  const rej = await db.select({ body: schema.publicationDrafts.body }).from(schema.publicationDrafts)
    .where(and(eq(schema.publicationDrafts.channel, channel), eq(schema.publicationDrafts.status, "rejected")))
    .orderBy(desc(schema.publicationDrafts.updatedAt)).limit(3);
  return {
    rejected: rej.map((r) => clip(stripSignature(r.body), 900)),
    edits: edits.map((e) => ({ before: clip(stripSignature(e.before), 1400), after: clip(stripSignature(e.after), 1400) })),
    published: pub.map((p) => clip(stripSignature(p.body), 1800)),
  };
}

/** The article's own editor writes one channel-native post in the owner's voice; the credit line is appended. */
export async function adaptArticle(articleId: string, channel: Channel): Promise<{ text: string; generation: Generation } | null> {
  const src = await articleSource(articleId);
  if (!src) return null;
  const p = PROFILES[channel];
  const learn = await learning(channel).catch(() => ({ edits: [], published: [] }));
  const { system, user } = buildPrompt(p, src, learn);
  const promptHash = createHash("sha256").update(system + user).digest("hex").slice(0, 16);
  const sign = (t: string) => `${t.trim()}\n\n${signature(src.agentId)}`;
  const base = { agentId: src.agentId, promptHash, learnedFrom: { edits: learn.edits.length, published: learn.published.length } };

  const { provider, model } = resolveModel(DEFAULT_PROVIDER, DEFAULT_MODEL);
  const avail = provider.available();
  const fallback = (reason: string) => {
    const t = templatePost(p, src);
    return { text: sign(t.text), generation: { ...base, mode: "template" as const, warnings: [reason], image: t.image } };
  };
  if (!avail.ok || provider.kind === "manual") return fallback(`модель недоступна: ${avail.ok ? "ручной режим" : avail.reason}`);

  let prompt = user; let errors: string[] = []; let inTok = 0; let outTok = 0; let usedModel = model;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await provider.generate({ model, system, user: prompt, temperature: 0.5, maxTokens: 4000, json: true, runId: `posts-${channel}-${promptHash}-${attempt}` });
      inTok += res.inputTokens ?? 0; outTok += res.outputTokens ?? 0; usedModel = res.model;
      const j = extractJson(res.text) as { text?: unknown; image?: Record<string, unknown> } & Partial<Record<keyof LinkedInParts, unknown>>;
      let text = typeof j.text === "string" ? j.text.trim() : "";
      let image: ImageSpec;
      if (channel === "linkedin") {
        // Bilingual news post: parts are checked, then assembled with one Sources line.
        errors = checkLinkedInParts(j);
        const parts = j as LinkedInParts;
        text = errors.length ? [parts.title_en, parts.en, parts.ru].filter((x) => typeof x === "string").join("\n\n") : assembleLinkedIn(parts, src);
        if (!errors.length) errors = checkPost(p, text, src);
        image = { ...cleanImage({ ...j.image, headline: parts.title_en }, src, p), headlineAlt: typeof parts.title_ru === "string" ? parts.title_ru.trim().slice(0, 110) : null };
      } else {
        errors = checkPost(p, text, src);
        image = cleanImage(j.image, src, p);
      }
      if (!errors.length) {
        return { text: sign(text), generation: { ...base, mode: "model", provider: provider.id, model: usedModel, inputTokens: inTok, outputTokens: outTok, costUsd: estimateCost(usedModel, inTok, outTok), warnings: [], image } };
      }
      prompt = `${user}\n\n# YOUR PREVIOUS ANSWER FAILED THE CHECK\n${errors.map((e) => `- ${e}`).join("\n")}\n\nPrevious text:\n${text}\n\nReturn a corrected JSON object only.`;
    } catch (e) {
      errors = [(e as Error).message.slice(0, 300)];
      break;
    }
  }
  await log("warn", "posts:adapt", `Post fell back to template (${channel})`, { errors });
  const fb = fallback(`модель не прошла проверку: ${errors.join("; ")}`);
  return { ...fb, generation: { ...fb.generation, provider: provider.id, model: usedModel, inputTokens: inTok, outputTokens: outTok, costUsd: estimateCost(usedModel, inTok, outTok) } };
}

/** Saves one post as a draft. */
export async function createPost(articleId: string, channel: Channel, auto: boolean) {
  const a = await db.query.articles.findFirst({ where: eq(schema.articles.id, articleId) });
  if (!a) return null;
  const out = await adaptArticle(a.id, channel);
  if (!out) return null;
  const [d] = await db.insert(schema.publicationDrafts).values({
    channel, language: PROFILES[channel].language, title: a.headline, body: out.text,
    originArticleId: a.id, sourceItemIds: a.citations.map((c) => c.sourceItemId), generation: { ...out.generation, auto },
  }).returning();
  return d;
}

/**
 * Pipeline stage "posts": every article of the edition gets a post per channel, written by its own editor.
 * Idempotent: an article/channel pair that already has a draft is skipped, so a retry continues where it stopped.
 */
export async function writeEditionPosts(editionDate: string, opts: { jobRunId?: string; concurrency?: number } = {}) {
  const all = await db.select({ id: schema.articles.id, agentId: schema.articles.agentId, headline: schema.articles.headline, dek: schema.articles.dek, body: schema.articles.body, topics: schema.storyClusters.topics })
    .from(schema.articles).leftJoin(schema.storyClusters, eq(schema.articles.clusterId, schema.storyClusters.id))
    .where(eq(schema.articles.editionDate, editionDate));
  // Owner's rule: technology gets published; geopolitics, climate, culture etc. are for reading unless the story is about technology.
  await refreshAgentOverrides();
  const known = new Set(listAgentIds());
  const cfgs = new Map<string, AgentConfig>();
  const cfgOf = (id: string) => { if (!cfgs.has(id) && known.has(id)) cfgs.set(id, loadAgent(id).config); return cfgs.get(id); };
  const arts = all.map((a) => ({ ...a, channels: postChannels(cfgOf(a.agentId), { topics: a.topics ?? [], text: [a.headline, a.dek ?? "", ...a.body.map((b) => b.text)].join(" ") }) }))
    .filter((a) => a.channels.length);
  if (!arts.length) return { articles: 0, created: 0, skipped: 0, templates: 0, costUsd: 0, readingOnly: all.length };
  // LinkedIn gets one post a day: the edition's lead story if it may go to LinkedIn, otherwise the first such article
  // in editor order (ORBIX first), so the daily LinkedIn post is always about technology.
  const ed = await db.query.editions.findFirst({ where: eq(schema.editions.editionDate, editionDate), orderBy: [desc(schema.editions.isCurrent), desc(schema.editions.version)] });
  const forLinkedIn = arts.filter((a) => a.channels.includes("linkedin"));
  const rank = (id: string) => AGENT_ORDER.indexOf(id) + 1 || 99;
  const leadId = forLinkedIn.find((a) => a.id === ed?.leadArticleId)?.id ?? [...forLinkedIn].sort((a, b) => rank(a.agentId) - rank(b.agentId))[0]?.id;
  const existing = await db.select({ a: schema.publicationDrafts.originArticleId, c: schema.publicationDrafts.channel }).from(schema.publicationDrafts)
    .where(inArray(schema.publicationDrafts.originArticleId, arts.map((a) => a.id)));
  const have = new Set(existing.map((e) => `${e.a}:${e.c}`));
  const jobs = arts.flatMap((a) => a.channels.filter((c) => c !== "linkedin" || a.id === leadId).map((c) => ({ articleId: a.id, channel: c })))
    .filter((j) => !have.has(`${j.articleId}:${j.channel}`));
  let created = 0; let templates = 0; let cost = 0; const failed: string[] = [];
  const queue = [...jobs];
  await Promise.all(Array.from({ length: opts.concurrency ?? 9 }, async () => {
    for (let j = queue.shift(); j; j = queue.shift()) {
      try {
        const d = await createPost(j.articleId, j.channel, true);
        if (d) { created++; if (d.generation?.mode === "template") templates++; cost += d.generation?.costUsd ?? 0; }
      } catch (e) { failed.push(`${j.channel}: ${(e as Error).message.slice(0, 200)}`); }
    }
  }));
  if (failed.length) await log("warn", "posts", `${failed.length} posts failed`, { failed }, opts.jobRunId);
  return { articles: arts.length, readingOnly: all.length - arts.length, created, skipped: have.size, templates, failed: failed.length, costUsd: cost };
}

const TECH_TOPICS = new Set(["ai", "technology", "software", "infrastructure", "incidents"]);
const TECH_TERMS = [
  "AI", "artificial intelligence", "machine learning", "LLM", "chip", "semiconductor", "data cent", "datacent", "GPU", "software", "robot",
  "satellite", "algorithm", "cloud", "cyber", "automation", "digital", "quantum comput",
  "ИИ", "искусственн", "нейросет", "машинн", "чип", "полупроводник", "дата-центр", "ЦОД", "алгоритм", "робот", "спутник", "цифров",
  "автоматизац", "облачн", "кибер", "программн", "квантов",
];
/** Is the article about technology or its impact? Story topics first, then at least two distinct technology terms in the text. */
export function isTechRelated(a: { topics: string[]; text: string }): boolean {
  if (a.topics.some((t) => TECH_TOPICS.has(t))) return true;
  const hits = TECH_TERMS.filter((t) => (/^\p{Lu}+$/u.test(t) ? new RegExp(`(^|[^\\p{L}])${t}([^\\p{L}]|$)`, "u") : new RegExp(t, "i")).test(a.text));
  return hits.length >= 2;
}
/** Channels this editor writes posts for, given its publishing mode. Unknown editor → all channels (legacy behaviour). */
export function postChannels(cfg: Pick<AgentConfig, "publishing"> | undefined, a: { topics: string[]; text: string }): Channel[] {
  if (!cfg) return [...CHANNELS];
  const { mode, channels } = cfg.publishing;
  if (mode === "never" || (mode === "tech_only" && !isTechRelated(a))) return [];
  return CHANNELS.filter((c) => channels.includes(c));
}
