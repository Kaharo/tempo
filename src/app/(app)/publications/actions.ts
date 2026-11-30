"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { adaptArticle } from "@/lib/aimos/adapt";
import { CHANNELS, PROFILES, type Channel } from "@/lib/aimos/channels";

/** One article → one native draft for the chosen channel (LinkedIn EN, Telegram RU, X EN). */
export async function createChannelDraft(form: FormData) {
  const articleId = String(form.get("articleId") ?? "");
  const channel = String(form.get("channel") ?? "") as Channel;
  const note = String(form.get("note") ?? "").slice(0, 1000);
  if (!CHANNELS.includes(channel)) return;
  const a = await db.query.articles.findFirst({ where: eq(schema.articles.id, articleId) });
  if (!a) return;
  const out = await adaptArticle(a.id, channel, note);
  if (!out) return;
  const [d] = await db.insert(schema.publicationDrafts).values({
    channel, language: PROFILES[channel].language, title: a.headline, body: out.text,
    originArticleId: a.id, sourceItemIds: a.citations.map((c) => c.sourceItemId), generation: out.generation,
  }).returning();
  revalidatePath("/publications");
  redirect(`/publications#d-${d.id}`);
}

export async function saveDraft(form: FormData) {
  const id = String(form.get("id")); const d = await db.query.publicationDrafts.findFirst({ where: eq(schema.publicationDrafts.id, id) });
  if (!d) return;
  const body = String(form.get("body") ?? d.body); const channel = String(form.get("channel") ?? d.channel);
  const changed = body !== d.body || channel !== d.channel;
  // Any edit creates a new version and voids review state: approvals are bound to a version.
  await db.update(schema.publicationDrafts).set({ body, channel, language: channel === "telegram" ? "ru" : "en", version: changed ? d.version + 1 : d.version, status: changed ? "draft" : d.status, updatedAt: new Date() }).where(eq(schema.publicationDrafts.id, id));
  revalidatePath("/publications");
}

export async function setDraftStatus(form: FormData) {
  const id = String(form.get("id")); const to = String(form.get("to"));
  const d = await db.query.publicationDrafts.findFirst({ where: eq(schema.publicationDrafts.id, id) });
  if (!d) return;
  if (to === "in_review" && d.status === "draft") await db.update(schema.publicationDrafts).set({ status: "in_review", updatedAt: new Date() }).where(eq(schema.publicationDrafts.id, id));
  if ((to === "approved" || to === "rejected") && d.status === "in_review") {
    await db.insert(schema.approvals).values({ draftId: d.id, draftVersion: d.version, channel: d.channel, language: d.language, decision: to, decidedBy: process.env.TEMPO_ADMIN_EMAIL ?? "owner" });
    await db.update(schema.publicationDrafts).set({ status: to, updatedAt: new Date() }).where(eq(schema.publicationDrafts.id, id));
  }
  // Owner approves straight from a draft: still recorded against the exact version, channel and language.
  if (to === "approved" && d.status === "draft") {
    await db.insert(schema.approvals).values({ draftId: d.id, draftVersion: d.version, channel: d.channel, language: d.language, decision: "approved", decidedBy: process.env.TEMPO_ADMIN_EMAIL ?? "owner" });
    await db.update(schema.publicationDrafts).set({ status: "approved", updatedAt: new Date() }).where(eq(schema.publicationDrafts.id, id));
  }
  // Manual publishing by the owner (copy / share sheet); TEMPO only records it.
  if (to === "published" && d.status === "approved") await db.update(schema.publicationDrafts).set({ status: "published", updatedAt: new Date() }).where(eq(schema.publicationDrafts.id, id));
  if (to === "archived") await db.update(schema.publicationDrafts).set({ status: "archived", updatedAt: new Date() }).where(eq(schema.publicationDrafts.id, id));
  revalidatePath("/publications");
}
