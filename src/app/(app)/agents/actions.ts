"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { EditablePatch, listAgentIds, loadFileAgent, refreshAgentOverrides } from "@/lib/agents/config";
import { syncAgents } from "@/lib/agents/sync";

const list = (v: FormDataEntryValue | null, sep = /[,\n]/) => String(v ?? "").split(sep).map((s) => s.trim()).filter(Boolean);
const text = (v: FormDataEntryValue | null) => String(v ?? "").replace(/\r\n/g, "\n").trim();
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export type SaveState = { ok: boolean; message: string } | null;

/**
 * Saves the owner's edits to one editor. Only fields that differ from the repository files are stored,
 * so a later change in agents/<id>/ still applies to everything the owner did not touch.
 */
export async function saveAgent(_prev: SaveState, form: FormData): Promise<SaveState> {
  const id = String(form.get("id") ?? "");
  if (!listAgentIds().includes(id)) return { ok: false, message: "Неизвестный редактор" };
  const file = loadFileAgent(id);
  const f = file.config;
  const channels = (["linkedin", "telegram", "x"] as const).filter((c) => form.get(`ch_${c}`) === "on");
  const candidate = {
    enabled: form.get("enabled") === "on",
    kicker: text(form.get("kicker")),
    domain: text(form.get("domain")),
    personality: text(form.get("personality")),
    topics: list(form.get("topics")),
    keywords: list(form.get("keywords")),
    temperature: Number(form.get("temperature")),
    banned_phrases: list(form.get("banned_phrases"), /\n/),
    publishing: { mode: String(form.get("mode")), channels, brief: text(form.get("brief")) },
  };
  const parsed = EditablePatch.safeParse(candidate);
  if (!parsed.success) return { ok: false, message: "Не сохранено: " + parsed.error.issues.map((i) => `${i.path.join(".")} — ${i.message}`).join("; ") };
  const c = parsed.data;
  const patch: EditablePatch = {};
  if (c.enabled !== f.enabled) patch.enabled = c.enabled;
  if (c.kicker !== f.kicker) patch.kicker = c.kicker;
  if (c.domain !== f.domain) patch.domain = c.domain;
  if (c.personality !== f.personality) patch.personality = c.personality;
  if (!same(c.topics, f.topics)) patch.topics = c.topics;
  if (!same(c.keywords, f.keywords)) patch.keywords = c.keywords;
  if (c.temperature !== f.model.temperature) patch.temperature = c.temperature;
  if (!same(c.banned_phrases, f.quality.banned_phrases)) patch.banned_phrases = c.banned_phrases;
  const pub = c.publishing!;
  const pubPatch: NonNullable<EditablePatch["publishing"]> = {};
  if (pub.mode !== f.publishing.mode) pubPatch.mode = pub.mode;
  if (!same(pub.channels, f.publishing.channels)) pubPatch.channels = pub.channels;
  if ((pub.brief ?? "") !== f.publishing.brief.trim()) pubPatch.brief = pub.brief;
  if (Object.keys(pubPatch).length) patch.publishing = pubPatch;

  const prompt = text(form.get("system_prompt"));
  const systemPrompt = prompt && prompt !== file.systemPrompt.replace(/\r\n/g, "\n").trim() ? prompt : null;
  if (systemPrompt && systemPrompt.length < 200) return { ok: false, message: "Не сохранено: инструкция короче 200 знаков — похоже, текст стёрт случайно." };

  if (!Object.keys(patch).length && !systemPrompt) {
    await db.delete(schema.agentOverrides).where(eq(schema.agentOverrides.agentId, id));
  } else {
    await db.insert(schema.agentOverrides).values({ agentId: id, patch, systemPrompt, updatedAt: new Date() })
      .onConflictDoUpdate({ target: schema.agentOverrides.agentId, set: { patch, systemPrompt, updatedAt: new Date() } });
  }
  await refreshAgentOverrides();
  const v = (await syncAgents()).find((x) => x.id === id);
  revalidatePath("/agents"); revalidatePath("/settings");
  return { ok: true, message: v?.changed ? `Сохранено. Новая версия v${v.version} — со следующего запуска.` : "Сохранено. Изменений нет." };
}

/** Drops the site edits: the editor goes back to agents/<id>/ files. */
export async function resetAgent(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!listAgentIds().includes(id)) return;
  await db.delete(schema.agentOverrides).where(eq(schema.agentOverrides.agentId, id));
  await refreshAgentOverrides();
  await syncAgents();
  revalidatePath("/agents"); revalidatePath("/settings");
}
