"use client";
import { useEffect, useRef, useState } from "react";

type Props = { id: string; channel: "linkedin" | "telegram" | "x"; text: string; version: number; canPublish: boolean };

const LABEL = { linkedin: "LinkedIn", telegram: "Telegram", x: "X" } as const;

/** Copy / share-sheet / open-in-app actions for one channel draft. Publishing itself is done by the owner. */
export default function ShareDraft({ id, channel, text, version, canPublish }: Props) {
  const [msg, setMsg] = useState("");
  const img = `/api/aimos/image/${id}?v=${version}`;
  // Prefetched so the share sheet opens inside the tap (iOS drops the gesture after a slow fetch).
  const file = useRef<File | null>(null);
  useEffect(() => {
    if (!canPublish) return;
    fetch(img).then((r) => (r.ok ? r.blob() : null)).then((b) => { if (b) file.current = new File([b], `aimos-${channel}.png`, { type: "image/png" }); }).catch(() => {});
  }, [img, channel, canPublish]);
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 2500); };

  const copy = async () => {
    try { await navigator.clipboard.writeText(text); flash("Текст скопирован"); } catch { flash("Не удалось скопировать — выделите текст вручную"); }
  };

  // Phone share sheet: picture + text in one go (Telegram puts the text as the caption).
  const share = async () => {
    try {
      const f = file.current;
      if (f && navigator.canShare?.({ files: [f], text })) { await navigator.share({ files: [f], text }); return; }
      await navigator.clipboard.writeText(text).catch(() => {});
      window.open(`${img}&download=1`, "_blank");
      flash("Текст скопирован, картинка скачивается");
    } catch (e) { if ((e as Error).name !== "AbortError") flash("Не получилось открыть меню «Поделиться»"); }
  };

  const openApp = () => {
    const t = encodeURIComponent(text);
    if (channel === "telegram") {
      const url = text.match(/https?:\/\/\S+/)?.[0] ?? "";
      const body = url ? text.replace(/\n*[^\n]*https?:\/\/\S+[^\n]*$/, "").trim() : text;
      window.open(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(body)}`, "_blank");
    } else if (channel === "linkedin") window.open(`https://www.linkedin.com/feed/?shareActive=true&text=${t}`, "_blank");
    else window.open(`https://x.com/intent/post?text=${t}`, "_blank");
  };

  return (
    <div style={{ display: "contents" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={img} alt={`Картинка к посту для ${LABEL[channel]}`} loading="lazy" className="post-img" />
      <div className="links post-share">
        <button type="button" onClick={copy}>Копировать текст</button>
        <a href={`${img}&download=1`}>Скачать картинку</a>
        {canPublish && <>
          <button type="button" onClick={share}>Поделиться с картинкой</button>
          <button type="button" onClick={openApp}>Открыть в {LABEL[channel]}</button>
        </>}
        {msg && <span className="cap" role="status">{msg}</span>}
      </div>
    </div>
  );
}
