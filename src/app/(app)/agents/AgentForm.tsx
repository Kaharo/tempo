"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { saveAgent, type SaveState } from "./actions";

export type AgentFormData = {
  id: string; name: string; enabled: boolean; kicker: string; domain: string; personality: string;
  topics: string[]; keywords: string[]; temperature: number; bannedPhrases: string[];
  mode: "always" | "tech_only" | "never"; channels: string[]; brief: string; systemPrompt: string;
};

const area = { width: "100%", marginTop: 6, padding: "10px 12px", font: "inherit", fontSize: 14, lineHeight: 1.5, resize: "vertical" } as const;
const select = { display: "block", width: "100%", height: 44, marginTop: 6, padding: "0 12px", font: "inherit", border: "1px solid var(--rule)", borderRadius: 14, background: "var(--card)" } as const;
const MODES = [
  { v: "always", l: "Публикую всё — посты к каждой статье" },
  { v: "tech_only", l: "Публикую только про технологии, остальное читаю" },
  { v: "never", l: "Только для чтения — постов нет" },
];
const CH = [{ v: "linkedin", l: "LinkedIn" }, { v: "telegram", l: "Telegram" }, { v: "x", l: "X" }];

function Save() {
  const { pending } = useFormStatus();
  return <button className="btn" type="submit" disabled={pending}>{pending ? "Сохраняю…" : "Сохранить"}</button>;
}

export default function AgentForm({ a }: { a: AgentFormData }) {
  const [state, action] = useActionState<SaveState, FormData>(saveAgent, null);
  return (
    <form action={action} style={{ marginTop: 14 }}>
      <input type="hidden" name="id" value={a.id} />
      <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14, marginBottom: 16 }}>
        <input type="checkbox" name="enabled" defaultChecked={a.enabled} style={{ width: 18, height: 18 }} /> Работает (выключенный редактор не пишет)
      </label>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "0 16px" }}>
        <label className="field">Рубрика на сайте<input name="kicker" defaultValue={a.kicker} maxLength={60} /></label>
        <label className="field">Температура (0 — строже, 1 — свободнее)<input name="temperature" type="number" step="0.05" min="0" max="1.5" defaultValue={a.temperature} /></label>
      </div>
      <label className="field">Область<textarea name="domain" rows={2} defaultValue={a.domain} style={area} /></label>
      <label className="field">Характер<textarea name="personality" rows={2} defaultValue={a.personality} style={area} /></label>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "0 16px" }}>
        <label className="field">Темы источников (через запятую)<input name="topics" defaultValue={a.topics.join(", ")} /></label>
        <label className="field">Ключевые слова для отбора новостей<textarea name="keywords" rows={3} defaultValue={a.keywords.join(", ")} style={area} /></label>
      </div>

      <h3 style={{ margin: "8px 0 10px", fontSize: 16 }}>Публикация</h3>
      <label className="field">Что идёт в посты<select name="mode" defaultValue={a.mode} style={select}>{MODES.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}</select></label>
      <fieldset style={{ border: 0, padding: 0, margin: "0 0 16px", display: "flex", gap: 18, flexWrap: "wrap", fontSize: 14 }}>
        <legend style={{ marginBottom: 6 }}>Каналы</legend>
        {CH.map((c) => <label key={c.v} style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" name={`ch_${c.v}`} defaultChecked={a.channels.includes(c.v)} style={{ width: 18, height: 18 }} />{c.l}</label>)}
      </fieldset>
      <label className="field">Формат постов этого редактора (добавляется к правилам канала)<textarea name="brief" rows={5} defaultValue={a.brief} style={area} /></label>

      <details style={{ margin: "4px 0 16px" }}>
        <summary style={{ cursor: "pointer", fontSize: 14, fontWeight: 600 }}>Полная инструкция и запрещённые фразы</summary>
        <p className="fine" style={{ marginTop: 8 }}>{"{{domain}}"} и {"{{personality}}"} подставляются из полей выше. Общие правила редакции и формат ответа — внизу страницы, они одинаковы для всех.</p>
        <label className="field">Инструкция редактора<textarea name="system_prompt" rows={18} defaultValue={a.systemPrompt} style={{ ...area, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 13 }} /></label>
        <label className="field">Запрещённые фразы (по одной на строку)<textarea name="banned_phrases" rows={6} defaultValue={a.bannedPhrases.join("\n")} style={area} /></label>
      </details>

      <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <Save />
        {state && <span role="status" className={state.ok ? "cap" : "warn"} style={{ fontSize: 14 }}>{state.message}</span>}
      </div>
    </form>
  );
}
