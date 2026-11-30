import type { InferSelectModel } from "drizzle-orm";
import type { schema } from "@/db/client";
import { fmtDate } from "@/components/ui";
import { createChannelDraft, saveDraft, setDraftStatus } from "@/app/(app)/publications/actions";
import { CHANNELS, PROFILES, type Channel } from "@/lib/aimos/channels";
import ShareDraft from "@/components/ShareDraft";

type Draft = InferSelectModel<typeof schema.publicationDrafts>;
export const POST_STATUS: Record<string, string> = { draft: "Черновик", in_review: "Ждёт решения", approved: "Согласовано", rejected: "Отклонено", scheduled: "Запланировано", published: "Опубликовано", archived: "Архив" };

const Act = ({ id, to, label, primary }: { id: string; to: string; label: string; primary?: boolean }) => (
  <form action={setDraftStatus} style={{ display: "inline" }}><input type="hidden" name="id" value={id} /><input type="hidden" name="to" value={to} />
    {primary ? <button className="btn grad">{label}</button> : <button>{label}</button>}</form>
);

/** One editor-written post: edit in place (edits teach the writers), approve, share. */
export default function PostCard({ d, showTitle = true }: { d: Draft; showTitle?: boolean }) {
  const ch = (CHANNELS.includes(d.channel as Channel) ? d.channel : "telegram") as Channel;
  const prof = PROFILES[ch];
  const g = d.generation;
  const over = d.body.length > prof.maxChars;
  const editable = d.status === "draft" || d.status === "rejected";
  return (
    <li className="post" id={`d-${d.id}`}>
      <div className="post-h">
        <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <span className="chip on">{prof.label} · {d.language.toUpperCase()}</span>
          {g?.agentId && <span className="chip">{g.agentId.toUpperCase()}</span>}
        </span>
        <span className={`tag${d.status === "approved" || d.status === "published" ? " solid" : ""}`}>{POST_STATUS[d.status]}</span>
      </div>
      {showTitle && <h3 style={{ fontSize: 17, fontWeight: 650, letterSpacing: "-0.015em", lineHeight: 1.35, margin: "4px 0 4px" }}>{d.title ?? "Без названия"}</h3>}
      <p className="cap">
        {d.body.length} / {prof.maxChars} знаков{over && " — длиннее лимита канала"} · версия {d.version} · {fmtDate(d.updatedAt, true)}
        {g && <> · {g.mode === "model" ? g.model : "шаблон без модели"}{g.learnedFrom && (g.learnedFrom.edits || g.learnedFrom.published) ? ` · учтено правок: ${g.learnedFrom.edits}, постов: ${g.learnedFrom.published}` : ""}</>}
      </p>
      {g?.warnings?.length ? <p className="cap warn">Внимание: {g.warnings.join("; ")}</p> : null}
      <div className="post-grid">
      {editable ? (
        <form action={saveDraft} className="post-text" style={{ margin: "12px 0 4px" }}>
          <input type="hidden" name="id" value={d.id} />
          <textarea name="body" aria-label={`Текст поста для ${prof.label}`} defaultValue={d.body} rows={ch === "x" ? 5 : ch === "telegram" ? 12 : 18} style={{ width: "100%", font: "inherit", fontSize: 15, lineHeight: 1.55, padding: 14 }} />
          <div style={{ marginTop: 10, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <button className="btn">Сохранить правки</button>
            <span className="cap">Правки запоминаются — следующие посты пишутся с их учётом.</span>
          </div>
        </form>
      ) : <div className="post-text" style={{ whiteSpace: "pre-wrap", fontSize: 15, lineHeight: 1.55, margin: "12px 0", color: "var(--ink)" }}>{d.body}</div>}
      <ShareDraft id={d.id} channel={ch} text={d.body} version={d.version} canPublish={d.status === "approved" || d.status === "published"} />
      <div className="links post-acts">
        {(d.status === "draft" || d.status === "in_review") && <Act id={d.id} to="approved" label="Согласовать" primary />}
        {d.status === "in_review" && <Act id={d.id} to="rejected" label="Отклонить" />}
        {d.status === "approved" && <Act id={d.id} to="published" label="Отметить: опубликовано" primary />}
        <Act id={d.id} to="archived" label="В архив" />
        {d.originArticleId && (
          <form action={createChannelDraft} style={{ display: "inline" }}>
            <input type="hidden" name="articleId" value={d.originArticleId} />
            <button name="channel" value={ch}>Написать заново</button>
          </form>
        )}
      </div>
      </div>
      {d.status === "approved" && <p className="cap" style={{ marginTop: 8 }}>Согласована версия {d.version}. «Поделиться с картинкой» откроет меню телефона, «Открыть в {prof.label}» — окно публикации с текстом.</p>}
    </li>
  );
}
