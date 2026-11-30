import { and, desc, eq, ne } from "drizzle-orm";
import Link from "next/link";
import { db, schema } from "@/db/client";
import { createChannelDraft } from "@/app/(app)/publications/actions";
import { CHANNELS, PROFILES } from "@/lib/aimos/channels";
import { POST_STATUS } from "@/components/PostCard";
import PendingButton from "@/components/PendingButton";

/** Posts the article's editor wrote for each channel, with a way to (re)write one. */
export default async function ArticlePosts({ articleId, editor }: { articleId: string; editor: string }) {
  const drafts = await db.select().from(schema.publicationDrafts)
    .where(and(eq(schema.publicationDrafts.originArticleId, articleId), ne(schema.publicationDrafts.status, "archived")))
    .orderBy(desc(schema.publicationDrafts.createdAt));
  return (
    <section style={{ marginTop: 40 }}>
      <h2>Посты по этой статье</h2>
      <p className="cap" style={{ margin: "10px 0 16px" }}>Пишет {editor.toUpperCase()} — в вашем стиле, с подписью «prepared by {editor.toUpperCase()}». Править и публиковать — в разделе «Посты».</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
        {CHANNELS.map((c) => {
          const d = drafts.find((x) => x.channel === c);
          return (
            <div key={c} className="post" style={{ margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="post-h" style={{ margin: 0 }}><span className="chip on">{PROFILES[c].label}</span>{d && <span className="tag">{POST_STATUS[d.status]}</span>}</div>
              {d ? <>
                <p style={{ fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap", display: "-webkit-box", WebkitLineClamp: 7, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{d.body}</p>
                <Link href={`/publications#d-${d.id}`} className="arrow" style={{ marginTop: "auto" }}>Открыть и править →</Link>
              </> : <>
                <p className="cap">Поста ещё нет.</p>
                <form action={createChannelDraft} style={{ marginTop: "auto" }}>
                  <input type="hidden" name="articleId" value={articleId} />
                  <PendingButton name="channel" value={c} label="Написать" pendingLabel="Пишет…" />
                </form>
              </>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
