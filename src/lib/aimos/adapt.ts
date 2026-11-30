import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { estimateCost, resolveModel } from "@/lib/ai/registry";
import { extractJson } from "@/lib/agents/output";
import { log } from "@/lib/log";
import { AGENT_KICKER } from "@/lib/home";
import { PROFILES, buildPrompt, checkPost, cleanImage, templatePost, type Channel, type DraftSource, type ImageSpec } from "./channels";

export type Generation = {
  mode: "model" | "template";
  provider?: string; model?: string; promptHash?: string;
  inputTokens?: number | null; outputTokens?: number | null; costUsd?: number | null;
  authorNote: string; warnings: string[]; image: ImageSpec;
};

// Defaults when no TEMPO_MODEL_PROVIDER override is set; same resolution as the N4U[42] editors.
const DEFAULT_PROVIDER = process.env.AIMOS_MODEL_PROVIDER ?? "anthropic";
const DEFAULT_MODEL = process.env.AIMOS_MODEL ?? "claude-sonnet-5-5";

export async function articleSource(articleId: string): Promise<DraftSource | null> {
  const a = await db.query.articles.findFirst({ where: eq(schema.articles.id, articleId) });
  if (!a) return null;
  return {
    headline: a.headline, dek: a.dek, body: a.body.map((b) => b.text), facts: a.facts, interpretation: a.interpretation, uncertainties: a.uncertainties,
    citations: a.citations.map((c) => ({ ref: c.ref, publisher: c.publisher, title: c.title, url: c.url, publishedAt: c.publishedAt })),
    editor: a.agentId.toUpperCase(), section: AGENT_KICKER[a.agentId] ?? a.section, editionDate: a.editionDate,
  };
}

/** Writes one channel-native post from an article. Falls back to a factual template when no model is reachable. */
export async function adaptArticle(articleId: string, channel: Channel, authorNote: string): Promise<{ text: string; generation: Generation } | null> {
  const src = await articleSource(articleId);
  if (!src) return null;
  const p = PROFILES[channel];
  const { system, user } = buildPrompt(p, src, authorNote);
  const promptHash = createHash("sha256").update(system + user).digest("hex").slice(0, 16);

  const { provider, model } = resolveModel(DEFAULT_PROVIDER, DEFAULT_MODEL);
  const avail = provider.available();
  const fallback = (reason: string) => {
    const t = templatePost(p, src, authorNote);
    return { text: t.text, generation: { mode: "template" as const, authorNote, warnings: [reason], image: t.image, promptHash } };
  };
  if (!avail.ok || provider.kind === "manual") return fallback(`модель недоступна: ${avail.ok ? "ручной режим" : avail.reason}`);

  let prompt = user; let errors: string[] = []; let inTok = 0; let outTok = 0; let usedModel = model;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await provider.generate({ model, system, user: prompt, temperature: 0.4, maxTokens: 3000, json: true, runId: `aimos-${channel}-${promptHash}-${attempt}` });
      inTok += res.inputTokens ?? 0; outTok += res.outputTokens ?? 0; usedModel = res.model;
      const j = extractJson(res.text) as { text?: unknown; image?: Record<string, unknown> };
      const text = typeof j.text === "string" ? j.text.trim() : "";
      errors = checkPost(p, text, src, authorNote);
      if (!errors.length) {
        return { text, generation: { mode: "model", provider: provider.id, model: usedModel, promptHash, inputTokens: inTok, outputTokens: outTok, costUsd: estimateCost(usedModel, inTok, outTok), authorNote, warnings: [], image: cleanImage(j.image, src, p) } };
      }
      prompt = `${user}\n\n# YOUR PREVIOUS ANSWER FAILED THE CHECK\n${errors.map((e) => `- ${e}`).join("\n")}\n\nPrevious text:\n${text}\n\nReturn a corrected JSON object only.`;
    } catch (e) {
      errors = [(e as Error).message.slice(0, 300)];
      break;
    }
  }
  await log("warn", "aimos:adapt", `Channel draft fell back to template (${channel})`, { errors });
  const fb = fallback(`модель не прошла проверку: ${errors.join("; ")}`);
  return { ...fb, generation: { ...fb.generation, provider: provider.id, model: usedModel, inputTokens: inTok, outputTokens: outTok, costUsd: estimateCost(usedModel, inTok, outTok) } };
}
