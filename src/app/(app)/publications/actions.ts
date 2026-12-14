"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { createPost } from "@/lib/aimos/adapt";
import { notRecommend, recommend } from "@/lib/publish";
import { CHANNELS, type Channel } from "@/lib/aimos/channels";

/** Asks the article's editor for a (new) post for one channel. */
export async function createChannelDraft(form: FormData) {
  const articleId = String(form.get("articleId") ?? "");
  const channel = String(form.get("channel") ?? "") as Channel;
  if (!CHANNELS.includes(channel)) return;
  const d = await createPost(articleId, channel, false);
  if (!d) return;
  revalidatePath("/aimos"); revalidatePath("/publications"); revalidatePath(`/article/${articleId}`);
  redirect(`/publications#d-${d.id}`);
}

export async function saveDraft(form: FormData) {
  const id = String(form.get("id")); const d = await db.query.publicationDrafts.findFirst({ where: eq(schema.publicationDrafts.id, id) });
  if (!d) return;
  const body = String(form.get("body") ?? d.body); const channel = String(form.get("channel") ?? d.channel);
  const changed = body !== d.body || channel !== d.channel;
  // The owner's correction of an editor-written post is what the writers learn his style from.
  if (body.trim() !== d.body.trim() && d.generation) {
    await db.insert(schema.voiceEdits).values({ draftId: d.id, channel: d.channel, language: d.language, agentId: d.generation.agentId ?? null, before: d.body, after: body });
  }
  // Any edit creates a new version and voids review state: approvals are bound to a version.
  await db.update(schema.publicationDrafts).set({ body, channel, language: channel === "telegram" ? "ru" : "en", version: changed ? d.version + 1 : d.version, status: changed ? "draft" : d.status,
    // The owner rewrote the text himself: the fact check of the old text no longer applies, responsibility is his.
    ...(changed && d.generation?.factCheck ? { generation: { ...d.generation, factCheck: { status: "owner" as const, issues: [], sources: d.generation.factCheck.sources } } } : {}),
    updatedAt: new Date() }).where(eq(schema.publicationDrafts.id, id));
  revalidatePath("/publications"); revalidatePath("/aimos");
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
  revalidatePath("/publications"); revalidatePath("/aimos");
}

/** 👍 — the owner's only decision: approve and publish (or queue until the channel is connected). */
export async function recommendPost(form: FormData) {
  await recommend(String(form.get("id")));
  revalidatePath("/publications"); revalidatePath("/aimos"); revalidatePath("/");
}

/** 👎 — reject; the post becomes a negative example for the writers. */
export async function notRecommendPost(form: FormData) {
  await notRecommend(String(form.get("id")));
  revalidatePath("/publications"); revalidatePath("/aimos"); revalidatePath("/");
}
