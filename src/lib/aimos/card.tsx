import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { PROFILES, type Channel, type ImageSpec } from "./channels";

const FONT_DIR = path.join(process.cwd(), "node_modules/@fontsource/onest/files");
let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 700; style: "normal" }[]> | null = null;
const loadFonts = () => (fonts ??= Promise.all(
  (["latin", "cyrillic"] as const).flatMap((sub) => ([400, 700] as const).map(async (weight) => ({
    name: sub === "latin" ? "Onest" : "Onest Cyrillic", weight, style: "normal" as const, data: await readFile(path.join(FONT_DIR, `onest-${sub}-${weight}-normal.woff`)),
  }))),
));

const fmt = (iso: string | null | undefined, lang: string) => iso ? new Intl.DateTimeFormat(lang === "ru" ? "ru-RU" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Almaty" }).format(new Date(iso)) : "";

export type CardInput = { channel: string; language: string; image: ImageSpec; dateIso: string; publishers: string[] };

/** Black-and-white post card in the TEMPO style, sized per channel. */
export async function renderCard(c: CardInput) {
  const p = PROFILES[c.channel as Channel] ?? PROFILES.linkedin;
  const img = c.image;
  const { width: W, height: H } = p.image;
  const u = W / 1200; // scale unit
  const square = H / W > 0.9;
  const publishers = [...new Set(c.publishers.map((x) => x.replace(/ — .*$/, "")))].slice(0, 4).join(" · ");
  const lang = c.language;
  const headSize = Math.round((img.headline.length > 70 ? 54 : 64) * u * (square ? 1.25 : 1));
  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: "#fff", color: "#0a0a0a", fontFamily: "Onest, Onest Cyrillic", padding: `${Math.round(64 * u)}px ${Math.round(72 * u)}px` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: `${Math.max(2, Math.round(3 * u))}px solid #0a0a0a`, paddingBottom: Math.round(20 * u), fontSize: Math.round(22 * u), letterSpacing: "0.14em", textTransform: "uppercase" }}>
          <span style={{ fontWeight: 700 }}>{img.kicker}</span>
          <span>{fmt(c.dateIso, lang)}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", gap: Math.round(36 * u) }}>
          <div style={{ fontSize: headSize, fontWeight: 700, lineHeight: 1.12, letterSpacing: "-0.02em", display: "flex" }}>{img.headline}</div>
          {img.statValue && (
            <div style={{ display: "flex", alignItems: "baseline", gap: Math.round(24 * u), borderTop: "1px solid #dcdcdc", paddingTop: Math.round(28 * u) }}>
              <span style={{ fontSize: Math.round(84 * u), fontWeight: 700, letterSpacing: "-0.03em" }}>{img.statValue}</span>
              {img.statLabel && <span style={{ fontSize: Math.round(28 * u), color: "#5c5c5c", maxWidth: Math.round(560 * u) }}>{img.statLabel}</span>}
            </div>
          )}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", borderTop: "1px solid #0a0a0a", paddingTop: Math.round(18 * u), fontSize: Math.round(20 * u), color: "#5c5c5c" }}>
          <span style={{ maxWidth: "70%", display: "flex" }}>{publishers ? `${lang === "ru" ? "Источники" : "Sources"}: ${publishers}` : ""}</span>
          <span style={{ fontWeight: 700, color: "#0a0a0a", letterSpacing: "0.08em" }}>AIMos</span>
        </div>
      </div>
    ),
    { width: W, height: H, fonts: await loadFonts() },
  );
}
