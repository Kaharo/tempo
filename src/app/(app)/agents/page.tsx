import { readFileSync } from "node:fs";
import path from "node:path";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { getOverride, listAgentIds, loadAgent, loadFileAgent, orderAgents, refreshAgentOverrides } from "@/lib/agents/config";
import { PageHead, fmtDate } from "@/components/ui";
import AgentForm from "./AgentForm";
import { resetAgent } from "./actions";
export const dynamic = "force-dynamic";

const MODE: Record<string, string> = { always: "публикую", tech_only: "публикую, если про технологии", never: "только читаю" };
const CH: Record<string, string> = { linkedin: "LinkedIn", telegram: "Telegram", x: "X" };

export default async function Agents() {
  await refreshAgentOverrides();
  const ids = orderAgents(listAgentIds());
  const agents = ids.map(loadAgent);
  const versions = await db.select().from(schema.agents);
  const lastRuns = await db.select({ agentId: schema.agentRuns.agentId, editionDate: schema.agentRuns.editionDate, finishedAt: schema.agentRuns.finishedAt, status: schema.agentRuns.status })
    .from(schema.agentRuns).where(and(inArray(schema.agentRuns.agentId, ids), eq(schema.agentRuns.status, "succeeded"))).orderBy(desc(schema.agentRuns.finishedAt)).limit(200);
  const shared = ["editorial.md", "writing.md", "output.md"].map((f) => ({ f, t: readFileSync(path.join(process.cwd(), "agents/shared", f), "utf8") }));
  const names = (m: string) => agents.filter((a) => a.config.enabled && a.config.publishing.mode === m).map((a) => a.config.name).join(", ");

  return (
    <div className="page wide">
      <PageHead kicker="N4U[42]" title="Редакторы" dek={`${agents.length} редакторов в одном месте. Правка здесь сохраняется как новая версия и действует со следующего запуска; файлы в репозитории не меняются.`} />
      <p className="fine" style={{ maxWidth: 720 }}>
        Правило: технологии и их влияние идут в посты, остальное — для чтения.{" "}
        Посты ко всем статьям: {names("always") || "никто"}. Посты только к статьям про технологии: {names("tech_only") || "никто"}.{names("never") && ` Только для чтения: ${names("never")}.`}
      </p>

      <nav aria-label="Редакторы" style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "18px 0 26px" }}>
        {agents.map((a) => <a key={a.config.id} href={`#${a.config.id}`} className={`chip${a.config.publishing.mode === "always" ? " on" : ""}`}>{a.config.name}</a>)}
      </nav>

      {agents.map((a) => {
        const c = a.config;
        const file = loadFileAgent(c.id);
        const ov = getOverride(c.id);
        const run = lastRuns.find((r) => r.agentId === c.id);
        return (
          <section key={c.id} id={c.id} className="post" style={{ scrollMarginTop: 24 }}>
            <div className="post-h">
              <h2 style={{ margin: 0 }}>{c.name} <span className="cap" style={{ fontWeight: 400 }}>· {c.kicker || "—"}</span></h2>
              <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {!c.enabled && <span className="tag">выключен</span>}
                <span className={`tag${c.publishing.mode === "always" ? " solid" : ""}`}>{MODE[c.publishing.mode]}</span>
                {ov && <span className="tag">изменён на сайте</span>}
              </span>
            </div>
            <p style={{ margin: "4px 0 6px" }}>{c.domain}</p>
            <p className="cap">
              {c.personality} · v{versions.find((v) => v.id === c.id)?.activeConfigVersion ?? "—"} · {c.model.provider} · {c.model.name}
              {c.publishing.mode !== "never" && ` · каналы: ${c.publishing.channels.map((x) => CH[x]).join(", ")}`}
              {` · последний выпуск: ${run ? fmtDate(run.finishedAt, true) : "ещё не писал"}`}
              {ov && ` · правка ${fmtDate(ov.updatedAt, true)}`}
            </p>
            <details>
              <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 14, marginTop: 8 }}>Изменить</summary>
              <AgentForm a={{
                id: c.id, name: c.name, enabled: c.enabled, kicker: c.kicker, domain: c.domain, personality: c.personality,
                topics: c.topics, keywords: c.keywords, temperature: c.model.temperature, bannedPhrases: c.quality.banned_phrases,
                mode: c.publishing.mode, channels: c.publishing.channels, brief: c.publishing.brief,
                systemPrompt: ov?.systemPrompt ?? file.systemPrompt,
              }} />
              {ov && (
                <form action={resetAgent} style={{ marginTop: 12 }}>
                  <input type="hidden" name="id" value={c.id} />
                  <button className="btn ghost" type="submit">Вернуть как в репозитории</button>
                </form>
              )}
            </details>
          </section>
        );
      })}

      <h2>Общие правила редакции</h2>
      <p className="fine">Одинаковы для всех редакторов и меняются только в репозитории (agents/shared/).</p>
      {shared.map((s) => (
        <details key={s.f} className="post">
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>{s.f}</summary>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.5, marginTop: 12 }}>{s.t}</pre>
        </details>
      ))}
    </div>
  );
}
