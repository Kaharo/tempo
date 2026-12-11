import { createHash } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { estimateCost, resolveModel } from "@/lib/ai/registry";
import { extractJson } from "@/lib/agents/output";
import { log } from "@/lib/log";
import { AGENT_KICKER } from "@/lib/home";
import { AGENT_ORDER, listAgentIds, loadAgent, refreshAgentOverrides, type AgentConfig } from "@/lib/agents/config";
import { loadSources, verifyPost, type FactCheck } from "./verify";
import { CHANNELS, PROFILES, assembleLinkedIn, cleanExample, buildPrompt, checkLinkedInParts, checkPost, cleanImage, signature, templatePost, type Channel, type DraftSource, type ImageSpec, type LinkedInParts, type Learning } from "./channels";

export type Generation = {
  mode: "model" | "template";
  agentId?: string; auto?: boolean;
  provider?: string; model?: string; promptHash?: string;
  inputTokens?: number | null; outputTokens?: number | null; costUsd?: number | null;
  /** Number of owner edits and published posts the prompt learned from. */
  learnedFrom?: { edits: number; published: number };
  /** Why the channel editor picked this story for this channel, and the angle the post is built on. */
  angle?: string; pickReason?: string;
  /** Guardrail: independent check of the post against the original sources. */
  factCheck?: FactCheck;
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
export async function adaptArticle(articleId: string, channel: Channel, angle?: string): Promise<{ text: string; generation: Generation } | null> {
  const base0 = await articleSource(articleId);
  if (!base0) return null;
  const src = { ...base0, angle };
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
        image = { ...cleanImage({ ...j.image, headline: parts.title_en }, src, p), headlineAlt: typeof parts.title_ru === "string" ? parts.title_ru.trim().slice(0, 110) : null, example: cleanExample((j.image as Record<string, unknown> | undefined)?.example) };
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
export async function createPost(articleId: string, channel: Channel, auto: boolean, pick?: { angle?: string; reason?: string }) {
  const a = await db.query.articles.findFirst({ where: eq(schema.articles.id, articleId) });
  if (!a) return null;
  const out = await adaptArticle(a.id, channel, pick?.angle);
  if (out && pick) out.generation = { ...out.generation, angle: pick.angle, pickReason: pick.reason };
  if (out) {
    // Guardrail: every post is checked against the original sources before the owner sees a Recommend button.
    const fc = await verifyPost(out.text, await loadSources(a.citations.map((c) => c.sourceItemId)));
    out.generation = { ...out.generation, factCheck: fc, costUsd: (out.generation.costUsd ?? 0) + (fc.costUsd ?? 0) };
  }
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
  // Channels that already have posts for this edition keep them (a retry only fills the gaps).
  const existing = await db.select({ a: schema.publicationDrafts.originArticleId, c: schema.publicationDrafts.channel }).from(schema.publicationDrafts)
    .where(inArray(schema.publicationDrafts.originArticleId, all.map((a) => a.id)));
  const done = new Set(existing.map((e) => e.c));
  const todo = CHANNELS.filter((c) => !done.has(c));
  const ed = await db.query.editions.findFirst({ where: eq(schema.editions.editionDate, editionDate), orderBy: [desc(schema.editions.isCurrent), desc(schema.editions.version)] });
  // The channel editor picks different stories and angles per channel: depth for LinkedIn, an edge for X,
  // something worth forwarding for the minders chat.
  const plan = todo.length ? await planChannels(arts, todo, ed?.leadArticleId ?? null, opts.jobRunId) : { picks: [], costUsd: 0 };
  const jobs = plan.picks;
  let created = 0; let templates = 0; let cost = plan.costUsd; const failed: string[] = [];
  const queue = [...jobs];
  await Promise.all(Array.from({ length: opts.concurrency ?? 9 }, async () => {
    for (let j = queue.shift(); j; j = queue.shift()) {
      try {
        const d = await createPost(j.articleId, j.channel, true, { angle: j.angle, reason: j.reason });
        if (d) { created++; if (d.generation?.mode === "template") templates++; cost += d.generation?.costUsd ?? 0; }
      } catch (e) { failed.push(`${j.channel}: ${(e as Error).message.slice(0, 200)}`); }
    }
  }));
  if (failed.length) await log("warn", "posts", `${failed.length} posts failed`, { failed }, opts.jobRunId);
  return { articles: arts.length, readingOnly: all.length - arts.length, planned: jobs.length, created, skippedChannels: [...done], templates, failed: failed.length, costUsd: cost };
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

type PlanArticle = { id: string; agentId: string; headline: string; dek: string | null; body: { text: string }[]; channels: Channel[] };
export type ChannelPick = { articleId: string; channel: Channel; angle?: string; reason?: string };
const PICK_LIMIT: Record<Channel, number> = { linkedin: 1, x: 3, telegram: 2 };

export const PLAN_SYSTEM = `You are the channel editor of minders News. The N4U[42] editors have written today's articles. You decide which stories go to which channel, and the angle for each — so that LinkedIn, X and Telegram get different, channel-native posts, not one story told three times.

Channels and what earns a place:
- linkedin (exactly 1): the story with the most depth for colleagues who build, buy or regulate AI — real consequences for companies, AI procurement, developers or regulators. Prefer a strategic shift over an incremental update. Angle: the one implication the analysis should be built around.
- x (up to 3): stories with the sharpest edge — a surprising number, a contrast, an irony, a quiet catch that makes people stop scrolling. Angle: the twist in a few words.
- telegram (0–2): what members of minders — AI engineers, product people and founders in Astana — would actually forward or discuss: new models and tools they can try, practical techniques, benchmarks, open releases, incidents with a lesson, things that change cost or access, Kazakhstan/Central Asia relevance. Skip pure corporate, finance or policy news unless it changes what builders can do. Return none rather than something weak. Angle: why minders should care, in one sentence.

Rules: give the same story to all three channels only if it is clearly the day's single biggest story. Base angles only on the article text. Use article ids exactly as given.
Return ONLY JSON: {"linkedin":[{"id":"…","angle":"…","reason":"…"}],"x":[…],"telegram":[…]}`;

/** Fallback without a model: lead story to LinkedIn and Telegram, up to two stories to X, in editor order. */
function fallbackPlan(arts: PlanArticle[], todo: Channel[], leadId: string | null): ChannelPick[] {
  const rank = (id: string) => AGENT_ORDER.indexOf(id) + 1 || 99;
  const sorted = [...arts].sort((a, b) => (a.id === leadId ? -1 : b.id === leadId ? 1 : rank(a.agentId) - rank(b.agentId)));
  return todo.flatMap((c) => sorted.filter((a) => a.channels.includes(c)).slice(0, c === "x" ? 2 : 1).map((a) => ({ articleId: a.id, channel: c })));
}

/** Validates a model plan against eligible articles and per-channel limits. */
export function parsePlan(raw: unknown, arts: PlanArticle[], todo: Channel[]): ChannelPick[] {
  const byId = new Map(arts.map((a) => [a.id, a]));
  const out: ChannelPick[] = [];
  const obj = (raw ?? {}) as Record<string, unknown>;
  for (const c of todo) {
    const list = Array.isArray(obj[c]) ? (obj[c] as Record<string, unknown>[]) : [];
    const seen = new Set<string>();
    for (const p of list) {
      const id = typeof p?.id === "string" ? p.id.trim() : "";
      const a = byId.get(id);
      if (!a || !a.channels.includes(c) || seen.has(id)) continue;
      seen.add(id);
      out.push({ articleId: id, channel: c, angle: typeof p.angle === "string" ? p.angle.slice(0, 400) : undefined, reason: typeof p.reason === "string" ? p.reason.slice(0, 300) : undefined });
      if (seen.size >= PICK_LIMIT[c]) break;
    }
  }
  return out;
}

async function planChannels(arts: PlanArticle[], todo: Channel[], leadId: string | null, jobRunId?: string): Promise<{ picks: ChannelPick[]; costUsd: number }> {
  const { provider, model } = resolveModel(DEFAULT_PROVIDER, DEFAULT_MODEL);
  if (!provider.available().ok || provider.kind === "manual") return { picks: fallbackPlan(arts, todo, leadId), costUsd: 0 };
  const list = arts.map((a) => `## id: ${a.id} · editor ${a.agentId.toUpperCase()}${a.id === leadId ? " · LEAD STORY" : ""} · may go to: ${a.channels.join(", ")}\n${a.headline}\n${a.dek ?? ""}\n${clip(a.body.map((b) => b.text).join(" "), 900)}`).join("\n\n");
  try {
    const res = await provider.generate({ model, system: PLAN_SYSTEM, user: `Channels to plan today: ${todo.join(", ")}\n\n# TODAY'S ARTICLES\n${list}`, temperature: 0.3, maxTokens: 2000, json: true, runId: `posts-plan-${createHash("sha256").update(list).digest("hex").slice(0, 12)}` });
    const picks = parsePlan(extractJson(res.text), arts, todo);
    const cost = estimateCost(res.model, res.inputTokens ?? 0, res.outputTokens ?? 0) ?? 0;
    // A channel the model left empty: LinkedIn and X always get something; Telegram may stay empty on purpose.
    const missing = todo.filter((c) => c !== "telegram" && !picks.some((p) => p.channel === c));
    return { picks: [...picks, ...fallbackPlan(arts, missing, leadId)], costUsd: cost };
  } catch (e) {
    await log("warn", "posts:plan", "Channel plan failed, using fallback", { error: (e as Error).message.slice(0, 300) }, jobRunId);
    return { picks: fallbackPlan(arts, todo, leadId), costUsd: 0 };
  }
}
