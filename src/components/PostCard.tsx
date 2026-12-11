import type { InferSelectModel } from "drizzle-orm";
import type { schema } from "@/db/client";
import { fmtDate } from "@/components/ui";
import { createChannelDraft, notRecommendPost, recommendPost, saveDraft } from "@/app/(app)/publications/actions";
import { CHANNELS, PROFILES, type Channel } from "@/lib/aimos/channels";
import { channelState } from "@/lib/publish";
import { publishable } from "@/lib/aimos/verify";
import ShareDraft from "@/components/ShareDraft";
import PendingButton from "@/components/PendingButton";

type Draft = InferSelectModel<typeof schema.publicationDrafts>;
type Job = InferSelectModel<typeof schema.distributionJobs>;
export const POST_STATUS: Record<string, string> = { draft: "Ждёт вашего решения", in_review: "Ждёт вашего решения", approved: "Рекомендовано", rejected: "Не рекомендовано", scheduled: "Запланировано", published: "Опубликовано", archived: "Архив" };

/**
 * One editor-written post. The owner reads it and makes one decision: recommend (it is published
 * automatically to this channel) or not. Editing is available but tucked away.
 */
export default function PostCard({ d, job, showTitle = true }: { d: Draft; job?: Job | null; showTitle?: boolean }) {
  const ch = (CHANNELS.includes(d.channel as Channel) ? d.channel : "telegram") as Channel;
  const prof = PROFILES[ch];
  const g = d.generation;
  const st = channelState(ch);
  const pending = d.status === "draft" || d.status === "in_review";
  const fc = g?.factCheck;
  const ok = publishable(fc);
  return (
    <li className="post" id={`d-${d.id}`}>
      <div className="post-h">
        <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <span className="chip on">→ {prof.label}</span>
          {g?.agentId && <span className="chip">{g.agentId.toUpperCase()}</span>}
        </span>
        <span className={`tag${d.status === "published" ? " solid" : ""}`}>{POST_STATUS[d.status]}</span>
      </div>
      {(g?.angle || g?.pickReason) && <p className="cap" style={{ margin: "2px 0 6px" }}>Почему в {prof.label}: {g.pickReason ?? g.angle}</p>}
      {showTitle && <h3 style={{ fontSize: 17, fontWeight: 650, letterSpacing: "-0.015em", lineHeight: 1.35, margin: "4px 0 4px" }}>{d.title ?? "Без названия"}</h3>}
      <div className="post-grid">
        <div className="post-text" style={{ whiteSpace: "pre-wrap", fontSize: 15.5, lineHeight: 1.55, margin: "12px 0", color: "var(--ink)" }}>{d.body}</div>
        <ShareDraft id={d.id} channel={ch} text={d.body} version={d.version} canPublish={ch === "linkedin" && (d.status === "approved" || d.status === "published")} />
        <div className="post-acts">
          {pending && (
            <div className="decide">
              {ok && <form action={recommendPost}><input type="hidden" name="id" value={d.id} /><PendingButton label={`👍 Рекомендую · ${prof.label}`} pendingLabel="Публикую…" variant="grad" /></form>}
              <form action={notRecommendPost}><input type="hidden" name="id" value={d.id} /><PendingButton label="👎 Не рекомендую" pendingLabel="…" variant="ghost" /></form>
            </div>
          )}
          {fc && <FactCheckNote fc={fc} pending={pending} />}
          <Outcome d={d} job={job ?? null} label={prof.label} connected={st.ok} manual={!!st.manual} missing={st.missing} />
        </div>
      </div>
      <details className="post-more">
        <summary>Править текст</summary>
        <form action={saveDraft} style={{ margin: "12px 0 4px" }}>
          <input type="hidden" name="id" value={d.id} />
          <textarea name="body" aria-label={`Текст поста для ${prof.label}`} defaultValue={d.body} rows={ch === "x" ? 5 : ch === "telegram" ? 12 : 18} style={{ width: "100%", font: "inherit", fontSize: 15, lineHeight: 1.55, padding: 14 }} />
          <div style={{ marginTop: 10, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <button className="btn">Сохранить правки</button>
            <span className="cap">Правки запоминаются — следующие посты пишутся с их учётом.</span>
          </div>
        </form>
        {d.originArticleId && (
          <form action={createChannelDraft} style={{ marginTop: 8 }}>
            <input type="hidden" name="articleId" value={d.originArticleId} />
            <button name="channel" value={ch} className="arrow">Написать заново</button>
          </form>
        )}
        <p className="cap">{d.body.length} / {prof.maxChars} знаков · версия {d.version} · {fmtDate(d.updatedAt, true)}{g && <> · {g.mode === "model" ? g.model : "шаблон без модели"}</>}</p>
        {g?.warnings?.length ? <p className="cap warn">Внимание: {g.warnings.join("; ")}</p> : null}
      </details>
    </li>
  );
}

function Outcome({ d, job, label, connected, manual, missing }: { d: Draft; job: Job | null; label: string; connected: boolean; manual: boolean; missing: string[] }) {
  if (d.status === "published") {
    return <p className="cap">Опубликовано в {label}{job?.externalUrl && <> · <a href={job.externalUrl} target="_blank" rel="noreferrer" className="arrow">открыть пост →</a></>}</p>;
  }
  if (d.status === "approved") {
    if (job?.status === "failed") return <p className="cap warn">Не удалось опубликовать в {label}: {job.error}. Повторю автоматически.</p>;
    if (manual) return <p className="cap">Рекомендовано. Автопубликации в {label} пока нет — «Поделиться с картинкой» или «Открыть в {label}» выше.</p>;
    if (!connected) return <p className="cap">Рекомендовано. {label} ещё не подключён ({missing.join(", ")}) — пост уйдёт сам, как только подключите.</p>;
    return <p className="cap">Рекомендовано, публикуется…</p>;
  }
  if (d.status === "rejected") return <p className="cap">Не рекомендовано — редакторы учтут это в следующих постах.</p>;
  return null;
}

function FactCheckNote({ fc, pending }: { fc: NonNullable<NonNullable<Draft["generation"]>["factCheck"]>; pending: boolean }) {
  if (fc.status === "passed") return <p className="cap">Факты сверены с первоисточниками ({fc.sources}){fc.issues.length ? <> · {fc.issues.join("; ")}</> : null}</p>;
  if (fc.status === "owner") return <p className="cap">Текст изменён вами — автоматическая проверка фактов к нему не применялась.</p>;
  return (
    <div className="cap warn" style={{ display: "flex", flexDirection: "column", gap: 4, margin: "4px 0 8px" }}>
      <b>{fc.status === "failed" ? "Не прошёл проверку фактов — публиковать нельзя:" : "Факты не проверены — публиковать нельзя:"}</b>
      {fc.issues.map((x, i) => <span key={i}>— {x}</span>)}
      {pending && <span>Исправьте текст в «Править текст» или нажмите «Не рекомендую».</span>}
    </div>
  );
}
