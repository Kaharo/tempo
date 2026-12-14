import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { renderCard } from "@/lib/aimos/card";
import { log } from "@/lib/log";
import { publishable } from "@/lib/aimos/verify";
import { postToTelegram, telegramConfigured } from "./telegram";
import { postToX, xConfigured } from "./x";

export type ChannelState = { ok: boolean; missing: string[]; manual?: boolean };

/** Which channels can publish by themselves right now (env-based, checked at call time). */
export function channelState(channel: string): ChannelState {
  if (channel === "x") return xConfigured();
  if (channel === "telegram") return telegramConfigured();
  // LinkedIn: personal-profile posting needs an approved LinkedIn app; for now the owner posts from the share sheet.
  return { ok: false, missing: ["LINKEDIN_ACCESS_TOKEN"], manual: true };
}

const OWNER = () => process.env.TEMPO_ADMIN_EMAIL ?? "owner";

/**
 * "Recommend": the only decision the owner makes. Records an approval bound to this exact version, channel
 * and language with an immediate window, then publishes if the channel is connected; otherwise the post
 * waits in the queue and goes out as soon as the channel is connected (see flushQueue).
 */
export async function recommend(draftId: string) {
  const d = await db.query.publicationDrafts.findFirst({ where: eq(schema.publicationDrafts.id, draftId) });
  if (!d || !["draft", "in_review", "rejected"].includes(d.status)) return null;
  // Guardrail: a post that failed (or never got) the fact check cannot be published.
  if (!publishable(d.generation?.factCheck)) return null;
  const now = new Date();
  const [ap] = await db.insert(schema.approvals).values({
    draftId: d.id, draftVersion: d.version, channel: d.channel, language: d.language, decision: "approved",
    windowStart: now, windowEnd: new Date(now.getTime() + 7 * 864e5), decidedBy: OWNER(), note: "recommend",
  }).returning();
  await db.update(schema.publicationDrafts).set({ status: "approved", updatedAt: now }).where(eq(schema.publicationDrafts.id, d.id));
  return publishApproved(d.id, ap.id);
}

/** "Not recommend": the post is rejected and kept as a negative example for the writers. */
export async function notRecommend(draftId: string) {
  const d = await db.query.publicationDrafts.findFirst({ where: eq(schema.publicationDrafts.id, draftId) });
  if (!d || !["draft", "in_review", "approved"].includes(d.status)) return;
  await db.insert(schema.approvals).values({ draftId: d.id, draftVersion: d.version, channel: d.channel, language: d.language, decision: "rejected", decidedBy: OWNER(), note: "not recommend" });
  await db.update(schema.publicationDrafts).set({ status: "rejected", updatedAt: new Date() }).where(eq(schema.publicationDrafts.id, d.id));
}

/** Publishes one approved draft once (idempotent per draft version and channel). */
export async function publishApproved(draftId: string, approvalId: string) {
  const d = await db.query.publicationDrafts.findFirst({ where: eq(schema.publicationDrafts.id, draftId) });
  if (!d || d.status !== "approved" || !publishable(d.generation?.factCheck)) return null;
  // The approval must be for exactly this version (an edit after approval needs a new decision).
  const ap = await db.query.approvals.findFirst({ where: eq(schema.approvals.id, approvalId) });
  if (!ap || ap.decision !== "approved" || ap.draftVersion !== d.version || ap.channel !== d.channel) return null;
  const st = channelState(d.channel);
  if (!st.ok) return { queued: true, missing: st.missing };
  const key = `${d.id}:v${d.version}:${d.channel}`;
  const existing = await db.query.distributionJobs.findFirst({ where: eq(schema.distributionJobs.idempotencyKey, key) });
  if (existing?.status === "succeeded") return { published: true, url: existing.externalUrl };
  const [job] = existing ? [existing] : await db.insert(schema.distributionJobs).values({ draftId: d.id, approvalId, channel: d.channel, idempotencyKey: key, status: "running" }).returning();
  try {
    let out: { id: string; url: string | null };
    if (d.channel === "x") out = await postToX(d.body);
    else {
      const a = d.originArticleId ? await db.query.articles.findFirst({ where: eq(schema.articles.id, d.originArticleId) }) : null;
      const card = await renderCard({
        channel: d.channel, language: d.language,
        image: d.generation?.image ?? { kicker: "", headline: d.title ?? "", statValue: null, statLabel: null },
        dateIso: a ? `${a.editionDate}T12:00:00Z` : d.createdAt.toISOString(),
        publishers: (a?.citations ?? []).map((c) => c.publisher), agentId: d.generation?.agentId ?? a?.agentId ?? null,
      });
      out = await postToTelegram(d.body, new Uint8Array(await card.arrayBuffer()));
    }
    await db.update(schema.distributionJobs).set({ status: "succeeded", externalPostId: out.id, externalUrl: out.url, attempts: job.attempts + 1, error: null, updatedAt: new Date() }).where(eq(schema.distributionJobs.id, job.id));
    await db.update(schema.publicationDrafts).set({ status: "published", updatedAt: new Date() }).where(eq(schema.publicationDrafts.id, d.id));
    return { published: true, url: out.url };
  } catch (e) {
    const msg = (e as Error).message.slice(0, 500);
    await db.update(schema.distributionJobs).set({ status: "failed", attempts: job.attempts + 1, error: msg, updatedAt: new Date() }).where(eq(schema.distributionJobs.id, job.id));
    await log("error", "publish", `Publishing to ${d.channel} failed`, { draftId: d.id, error: msg });
    return { failed: true, error: msg };
  }
}

/** Sends recommended posts that were waiting for a channel to be connected, or failed (≤ 3 attempts). Runs on every tick. */
export async function flushQueue() {
  const rows = await db.select({ d: schema.publicationDrafts.id, ch: schema.publicationDrafts.channel }).from(schema.publicationDrafts)
    .where(and(eq(schema.publicationDrafts.status, "approved"), inArray(schema.publicationDrafts.channel, ["x", "telegram"])));
  let sent = 0;
  for (const r of rows) {
    if (!channelState(r.ch).ok) continue;
    const ap = await db.query.approvals.findFirst({ where: and(eq(schema.approvals.draftId, r.d), eq(schema.approvals.decision, "approved")), orderBy: (t, { desc }) => [desc(t.createdAt)] });
    if (!ap || (ap.windowEnd && ap.windowEnd < new Date())) continue;
    const job = await db.query.distributionJobs.findFirst({ where: eq(schema.distributionJobs.draftId, r.d), orderBy: (t, { desc }) => [desc(t.createdAt)] });
    if (job && job.attempts >= 3) continue;
    const res = await publishApproved(r.d, ap.id);
    if (res && "published" in res) sent++;
  }
  return { sent };
}
