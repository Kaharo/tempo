import { and, count, desc, eq, ne } from "drizzle-orm";
import Link from "next/link";
import { db, schema } from "@/db/client";
import { aimosSummary, fmtPct } from "@/lib/home";
import { Integrations, PageHead, fmtDate } from "@/components/ui";
import { CHANNELS, PROFILES, type Channel } from "@/lib/aimos/channels";
import PostCard from "@/components/PostCard";

type Row = Awaited<ReturnType<typeof listDrafts>>[number];
const listDrafts = (ch: Channel | null) => db.select().from(schema.publicationDrafts).where(ch ? and(ne(schema.publicationDrafts.status, "archived"), eq(schema.publicationDrafts.channel, ch)) : ne(schema.publicationDrafts.status, "archived")).orderBy(desc(schema.publicationDrafts.createdAt)).limit(60);
const ORDER: Record<string, number> = { linkedin: 0, telegram: 1, x: 2 };
/** One block per article (newest first), its posts in LinkedIn → Telegram → X order. */
function groups(rows: Row[]) {
  const map = new Map<string, { key: string; articleId: string | null; title: string; agentId: string | null; items: Row[] }>();
  for (const r of rows) {
    const key = r.originArticleId ?? r.id;
    if (!map.has(key)) map.set(key, { key, articleId: r.originArticleId, title: r.title ?? "Без названия", agentId: r.generation?.agentId ?? null, items: [] });
    map.get(key)!.items.push(r);
  }
  for (const g of map.values()) g.items.sort((a, b) => (ORDER[a.channel] ?? 9) - (ORDER[b.channel] ?? 9) || +b.createdAt - +a.createdAt);
  return [...map.values()];
}

const path = (m: string) => (m === "dashboard" ? "/aimos" : "/publications");

export default async function Aimos({ mode, channel }: { mode: "publications" | "dashboard"; channel?: string }) {
  const ch = CHANNELS.includes(channel as Channel) ? (channel as Channel) : null;
  const base = path(mode);
  const [s, drafts, approvals, jobs, learned] = await Promise.all([
    aimosSummary(),
    listDrafts(ch),
    db.select().from(schema.approvals).orderBy(desc(schema.approvals.createdAt)).limit(20),
    db.select().from(schema.distributionJobs).orderBy(desc(schema.distributionJobs.createdAt)).limit(20),
    db.select({ n: count() }).from(schema.voiceEdits),
  ]);
  return (
    <div className="page wide">
      {mode === "publications"
        ? <PageHead kicker="Посты" title="Посты редакторов" dek="Каждый редактор N4U[42] пишет по своей статье посты для LinkedIn, Telegram и X — в вашем стиле, с подписью «prepared by …». Правьте прямо здесь: каждая правка сохраняется, и следующие посты пишутся с её учётом." />
        : <PageHead kicker="Посты" title="Производство и дистрибуция" dek="Посты редакторов, каналы и решения — только по сохранённым данным." />}
      <div className="trio" style={{ borderTop: "1px solid var(--rule)" }}>
        <div><div className="stat">{s.published}</div><div className="stat-l">вышло</div></div>
        <div><div className="stat">{s.drafts}</div><div className="stat-l">в работе</div></div>
        <div><div className="stat">{learned[0]?.n ?? 0}</div><div className="stat-l">ваших правок выучено · согласовано: {s.approved}</div></div>
      </div>
      <div className="line"><span>Охват</span><span className="val">{s.reachDelta == null ? <span className="muted">{s.hasReach ? "мало данных для сравнения" : "нет данных: аналитика каналов не подключена"}</span> : <><b>{fmtPct(s.reachDelta)}</b> за неделю</>}</span></div>

      <div className="links" style={{ margin: "28px 0 6px" }}>
        <Link href={base} className={`chip${ch ? "" : " on"}`} style={{ border: 0 }}>Все</Link>
        {CHANNELS.map((c) => <Link key={c} href={`${base}?ch=${c}`} className={`chip${ch === c ? " on" : ""}`} style={{ border: 0 }}>{PROFILES[c].label}</Link>)}
      </div>
      {drafts.length === 0 && <p className="empty" style={{ padding: "18px 0" }}>Постов пока нет. Их пишут редакторы сразу после выхода выпуска; для отдельной статьи — кнопки внизу статьи.</p>}
      <ul className="list" style={{ marginTop: 4 }}>
        {groups(drafts).map((g) => (
          <li key={g.key} className="post-group">
            <h3>{g.articleId ? <Link href={`/article/${g.articleId}`}>{g.title}</Link> : g.title}{g.agentId && <span className="cap" style={{ fontWeight: 500, letterSpacing: 0 }}> · {g.agentId.toUpperCase()}</span>}</h3>
            <ul className="list">{g.items.map((d) => <PostCard key={d.id} d={d} showTitle={false} />)}</ul>
          </li>
        ))}
      </ul>

      <h2>Каналы</h2>
      <Integrations categories={["publishing"]} />
      {mode === "dashboard" && <>
        <h2>Решения</h2>
        {approvals.length ? <div className="tbl-wrap" tabIndex={0} role="region" aria-label="Таблица"><table className="tbl"><thead><tr><th>Когда</th><th>Решение</th><th>Канал</th><th>Версия</th></tr></thead><tbody>
          {approvals.map((a) => <tr key={a.id}><td>{fmtDate(a.createdAt, true)}</td><td>{a.decision === "approved" ? "согласовано" : "отклонено"}</td><td>{a.channel} · {a.language}</td><td>{a.draftVersion}</td></tr>)}
        </tbody></table></div> : <p className="empty" style={{ padding: "18px 0" }}>Решений пока не было.</p>}
        <h2>Отправки</h2>
        {jobs.length ? <ul className="list">{jobs.map((j) => <li key={j.id}>{j.channel} · {j.status} · {fmtDate(j.createdAt, true)}</li>)}</ul> : <p className="empty" style={{ padding: "18px 0" }}>Отправок не было: ни один канал публикации не подключён.</p>}
      </>}
    </div>
  );
}
