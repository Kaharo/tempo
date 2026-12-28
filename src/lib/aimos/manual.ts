import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { CHANNELS, PROFILES, signature, type Channel } from "./channels";
import { verifyPost, type SourceText } from "./verify";

export type ManualPost = {
  /** Fixed UUID: makes the import idempotent and keeps the owner's later edits and decisions. */
  id: string; channel: Channel; language: string; agentId: string; title: string; body: string;
  image: string; writtenBy: string; angle?: string; sources: SourceText[];
};
export const MANUAL_POSTS_DIR = path.join(process.cwd(), "data", "manual", "posts");

export const manualPostText = (p: ManualPost) => `${p.body.trim()}\n\n${signature(p.agentId)}`;

export function checkManualPost(p: ManualPost): string[] {
  const e: string[] = [];
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(p.id)) e.push("bad id");
  if (!CHANNELS.includes(p.channel)) return [...e, "unknown channel"];
  if (manualPostText(p).length > PROFILES[p.channel].maxChars) e.push("text is over the channel limit");
  if (!p.sources?.length) e.push("no sources");
  if (!/^[a-z0-9-]+\.png$/.test(p.image) || !existsSync(path.join(MANUAL_POSTS_DIR, p.image))) e.push("image not found");
  return e;
}

export function readManualPosts(): ManualPost[] {
  if (!existsSync(MANUAL_POSTS_DIR)) return [];
  return readdirSync(MANUAL_POSTS_DIR).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(path.join(MANUAL_POSTS_DIR, f), "utf8")));
}

/** Adds ready-made posts as drafts waiting for the owner's decision. They pass the same fact-check guardrail; nothing is published here. */
export async function importManualPosts() {
  for (const p of readManualPosts()) {
    const errors = checkManualPost(p);
    if (errors.length) { console.log(`[manual-posts] ${p.id} skipped: ${errors.join("; ")}`); continue; }
    if (await db.query.publicationDrafts.findFirst({ where: eq(schema.publicationDrafts.id, p.id) })) continue;
    const factCheck = await verifyPost(p.body, p.sources);
    await db.insert(schema.publicationDrafts).values({
      id: p.id, channel: p.channel, language: p.language, title: p.title, body: manualPostText(p),
      generation: { mode: "model", model: p.writtenBy, agentId: p.agentId, angle: p.angle, factCheck, warnings: [], image: { kicker: "", headline: p.title, asset: p.image } },
    }).onConflictDoNothing();
    console.log(`[manual-posts] ${p.title}: added, fact check ${factCheck.status}`);
  }
}
