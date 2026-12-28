import { readFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { renderCard } from "@/lib/aimos/card";

export const runtime = "nodejs";

/** PNG card for a channel draft. Text comes only from the stored draft and its article. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("not found", { status: 404 });
  const d = await db.query.publicationDrafts.findFirst({ where: eq(schema.publicationDrafts.id, id) });
  if (!d) return new Response("not found", { status: 404 });
  const a = d.originArticleId ? await db.query.articles.findFirst({ where: eq(schema.articles.id, d.originArticleId) }) : null;
  const asset = d.generation?.image?.asset;
  const ready = asset && /^[a-z0-9-]+\.png$/.test(asset) ? await readFile(path.join(process.cwd(), "data", "manual", "posts", asset)).catch(() => null) : null;
  const res = ready ? new Response(new Uint8Array(ready), { headers: { "Content-Type": "image/png" } }) : await renderCard({
    channel: d.channel, language: d.language,
    image: d.generation?.image ?? { kicker: "", headline: d.title ?? "", statValue: null, statLabel: null },
    dateIso: a ? `${a.editionDate}T12:00:00Z` : d.createdAt.toISOString(),
    publishers: (a?.citations ?? []).map((c) => c.publisher),
    agentId: d.generation?.agentId ?? a?.agentId ?? null,
  });
  const download = new URL(req.url).searchParams.has("download");
  res.headers.set("Cache-Control", "private, max-age=60");
  if (download) res.headers.set("Content-Disposition", `attachment; filename="aimos-${d.channel}-${d.id.slice(0, 8)}-v${d.version}.png"`);
  return res;
}
