"use client";
import { useFormStatus } from "react-dom";

const CHANNELS = [
  { id: "linkedin", label: "LinkedIn", hint: "EN · пост в стиле minders" },
  { id: "telegram", label: "Telegram", hint: "RU · minders, сразу в канал" },
  { id: "x", label: "X", hint: "EN · одна мысль" },
] as const;

function Buttons() {
  const { pending, data } = useFormStatus();
  const busy = pending ? String(data?.get("channel") ?? "") : "";
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginTop: 12 }}>
      {CHANNELS.map((c) => (
        <button key={c.id} className="btn" type="submit" name="channel" value={c.id} disabled={pending} style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", height: "auto", padding: "10px 14px", opacity: pending && busy !== c.id ? 0.4 : 1 }}>
          <span>{busy === c.id ? "Готовлю…" : c.label}</span>
          <span style={{ fontSize: 12, fontWeight: 400, opacity: 0.75 }}>{c.hint}</span>
        </button>
      ))}
    </div>
  );
}

/** Article → native draft for one channel. The note is the only place the owner's own opinion comes from. */
export default function ChannelDraftForm({ articleId, action }: { articleId: string; action: (f: FormData) => Promise<void> }) {
  return (
    <form action={action} style={{ marginTop: 32, borderTop: "1px solid var(--rule)", paddingTop: 20 }}>
      <h2 style={{ marginTop: 0 }}>Подготовить публикацию</h2>
      <input type="hidden" name="articleId" value={articleId} />
      <label className="cap" htmlFor="note">Ваша мысль — необязательно. Без неё пост выйдет без мнения от первого лица.</label>
      <textarea id="note" name="note" rows={3} maxLength={1000} placeholder="1–2 предложения своими словами" style={{ width: "100%", font: "inherit", fontSize: 15, padding: 12, border: "1px solid var(--ink)", marginTop: 6 }} />
      <Buttons />
      <p className="cap" style={{ marginTop: 10 }}>Черновик сохранится в «Публикациях» вместе с картинкой. Наружу ничего не уходит без вашего решения.</p>
    </form>
  );
}
