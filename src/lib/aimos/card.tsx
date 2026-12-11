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

let logo: Promise<string> | null = null;
const loadLogo = () => (logo ??= readFile(path.join(process.cwd(), "public/minders-logo.png")).then((b) => `data:image/png;base64,${b.toString("base64")}`));

export type CardInput = { channel: string; language: string; image: ImageSpec; dateIso: string; publishers: string[]; agentId?: string | null };

const INK = "#0b1020", MUTED = "#657087", LINE = "#dce3ef", PAPER = "#f7f8fc";
const GRAD = "linear-gradient(110deg, #275cff 0%, #7655ff 52%, #e726cc 100%)";

/** Post card in the minders style (palette and type of minders.kz), sized per channel. */
export async function renderCard(c: CardInput) {
  const p = PROFILES[c.channel as Channel] ?? PROFILES.linkedin;
  const img = c.image;
  const { width: W, height: H } = p.image;
  const tall = H / W > 1.1;
  // Portrait (LinkedIn 4:5) is read on phones: larger type per pixel.
  const u = tall ? W / 1000 : W / 1200;
  const square = H / W > 0.9;
  const publishers = [...new Set(c.publishers.map((x) => x.replace(/ — .*$/, "")))].slice(0, tall ? 5 : 4).join(" · ");
  const lang = c.language;
  const headSize = Math.round((img.headline.length > 70 ? 56 : 66) * u * (tall ? 1.18 : square ? 1.25 : 1));
  const px = (n: number) => Math.round(n * u);
  const logoSrc = await loadLogo();
  if (img.headlineAlt) return renderBilingual(c, W, H, logoSrc);
  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", position: "relative", background: PAPER, color: INK, fontFamily: "Onest, Onest Cyrillic", padding: `${px(60)}px ${px(72)}px`, overflow: "hidden", justifyContent: square ? "center" : "flex-start", gap: square ? px(64) : 0 }}>
        <div style={{ position: "absolute", right: -px(220), top: -px(260), width: px(640), height: px(640), borderRadius: 9999, background: "radial-gradient(circle at 35% 40%, rgba(118,85,255,.30), rgba(39,92,255,.16) 45%, rgba(247,248,252,0) 70%)", display: "flex" }} />
        <div style={{ position: "absolute", right: tall ? -px(110) : square ? -px(40) : -px(90), top: tall ? px(150) : square ? -px(150) : -px(120), width: px(300), height: px(300), borderRadius: 9999, border: `${Math.max(1, px(1.5))}px solid rgba(118,85,255,.28)`, display: "flex" }} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: px(12) }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logoSrc} width={px(44)} height={px(44)} alt="" />
            <span style={{ fontSize: px(32), fontWeight: 700, letterSpacing: "-0.06em", display: "flex", gap: px(8) }}>
              <span>minders</span><span style={{ backgroundImage: "linear-gradient(105deg, #7655ff, #275cff 62%, #2fa6ff)", backgroundClip: "text", color: "transparent" }}>news</span>
            </span>
          </div>
          <span style={{ fontSize: px(19), color: MUTED, letterSpacing: "0.12em", textTransform: "uppercase" }}>{fmt(c.dateIso, lang)}</span>
        </div>
        {/* square/portrait: everything sits in a centred band, so feed previews that crop top and bottom keep the logo and credit */}
        <div style={{ display: "flex", flexDirection: "column", flexGrow: square ? 0 : 1, justifyContent: "center", gap: px(30) }}>
          <div style={{ display: "flex", fontSize: px(20), fontWeight: 700, letterSpacing: "0.24em", textTransform: "uppercase" }}>
            <span style={{ color: "#275cff", paddingRight: px(14) }}>/</span><span>{img.kicker}</span>
          </div>
          <div style={{ fontSize: headSize, fontWeight: 700, lineHeight: 1.06, letterSpacing: "-0.035em", display: "flex", flexWrap: "wrap", columnGap: "0.24em", maxWidth: square ? "100%" : "92%" }}>
            {/* word by word, so hyphenated words ("AI-chip", "ИИ-чипами") never break at the hyphen */}
            {img.headline.split(/\s+/).map((w, i) => <span key={i} style={{ whiteSpace: "nowrap" }}>{w}</span>)}
          </div>
          {img.statValue && (
            <div style={{ display: "flex", flexDirection: tall ? "column" : "row", alignItems: tall ? "flex-start" : "center", gap: tall ? px(4) : px(22), marginTop: tall ? px(16) : 0 }}>
              <span style={{ fontSize: px(tall ? 150 : 80), lineHeight: 1, fontWeight: 700, letterSpacing: "-0.04em", backgroundImage: GRAD, backgroundClip: "text", color: "transparent" }}>{img.statValue}</span>
              {img.statLabel && <span style={{ fontSize: px(tall ? 30 : 26), color: MUTED, maxWidth: px(tall ? 760 : 560), lineHeight: 1.3 }}>{img.statLabel}</span>}
            </div>
          )}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: `1px solid ${LINE}`, paddingTop: px(18), fontSize: px(tall ? 17 : 19), color: MUTED, gap: px(24) }}>
          <span style={{ maxWidth: tall ? "58%" : "62%", display: "flex", lineHeight: 1.4 }}>{publishers ? `${lang === "ru" ? "Источники" : "Sources"}: ${publishers}` : ""}</span>
          {c.agentId && <span style={{ display: "flex", alignItems: "center", gap: px(8), color: INK, fontWeight: 700, whiteSpace: "nowrap" }}><span style={{ width: px(10), height: px(10), borderRadius: 9999, backgroundImage: GRAD, display: "flex" }} />prepared by {c.agentId.toUpperCase()}</span>}
        </div>
      </div>
    ),
    { width: W, height: H, fonts: await loadFonts() },
  );
}

const words = (t: string, style?: Record<string, string>) => t.split(/\s+/).filter(Boolean).map((w, i) => <span key={i} style={{ whiteSpace: "nowrap", ...style }}>{w}</span>);
const gradText = { backgroundImage: GRAD, backgroundClip: "text", color: "transparent" };

/** LinkedIn news of the day: English headline (its second half in gradient), Russian headline below, editor credit. */
async function renderBilingual(c: CardInput, W: number, H: number, logoSrc: string) {
  const en = c.image.headline.trim();
  const m = en.match(/^(.+?[.!?:])\s+(.+)$/);
  const [first, second] = m ? [m[1], m[2]] : [en, ""];
  const enSize = en.length > 60 ? 64 : 76;
  const ruSize = (c.image.headlineAlt ?? "").length > 60 ? 46 : 54;
  const tags = [...new Set(c.publishers.map((x) => x.replace(/ — .*$/, "").replace(/\s*\(.*$/, "").trim()))].slice(0, 4).join(" · ");
  if (c.image.example) return renderExample(c, W, H, logoSrc, first, second, tags);
  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", justifyContent: "center", gap: 64, position: "relative", background: PAPER, color: INK, fontFamily: "Onest, Onest Cyrillic", padding: "60px 84px", overflow: "hidden" }}>
        <div style={{ position: "absolute", right: -220, top: -260, width: 640, height: 640, borderRadius: 9999, background: "radial-gradient(circle at 35% 40%, rgba(118,85,255,.30), rgba(39,92,255,.16) 45%, rgba(247,248,252,0) 70%)", display: "flex" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoSrc} width={44} height={44} alt="" />
          <span style={{ fontSize: 32, fontWeight: 700, letterSpacing: "-0.06em", display: "flex", gap: 8 }}>
            <span>minders</span><span style={{ backgroundImage: "linear-gradient(105deg, #7655ff, #275cff 62%, #2fa6ff)", backgroundClip: "text", color: "transparent" }}>news</span>
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 40 }}>
          <div style={{ display: "flex", flexWrap: "wrap", columnGap: "0.24em", fontSize: enSize, fontWeight: 700, lineHeight: 1.05, letterSpacing: "-0.035em" }}>
            {words(first)}{second && words(second, gradText)}
          </div>
          <div style={{ display: "flex", width: 120, height: 4, borderRadius: 4, backgroundImage: GRAD }} />
          <div style={{ display: "flex", flexWrap: "wrap", columnGap: "0.24em", fontSize: ruSize, fontWeight: 700, lineHeight: 1.12, letterSpacing: "-0.03em", color: "#2a3349" }}>{words(c.image.headlineAlt ?? "")}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: `1px solid ${LINE}`, paddingTop: 20, fontSize: 21, color: MUTED, gap: 24 }}>
          <span style={{ display: "flex" }}>{tags}</span>
          {c.agentId && <span style={{ display: "flex", alignItems: "center", gap: 8, color: INK, fontWeight: 700, whiteSpace: "nowrap" }}><span style={{ width: 10, height: 10, borderRadius: 9999, backgroundImage: GRAD, display: "flex" }} />prepared by {c.agentId.toUpperCase()}</span>}
        </div>
      </div>
    ),
    { width: W, height: H, fonts: await loadFonts() },
  );
}

const MONO = { fontFamily: "Onest, Onest Cyrillic", letterSpacing: "0" };

/** Bilingual card with an infographic: a few raw inputs → what they become (the post's worked example). */
async function renderExample(c: CardInput, W: number, H: number, logoSrc: string, first: string, second: string, tags: string) {
  const ex = c.image.example!;
  const ru = c.image.headlineAlt ?? "";
  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", justifyContent: "center", gap: 40, position: "relative", background: PAPER, color: INK, fontFamily: "Onest, Onest Cyrillic", padding: "56px 84px", overflow: "hidden" }}>
        <div style={{ position: "absolute", right: -220, top: -260, width: 640, height: 640, borderRadius: 9999, background: "radial-gradient(circle at 35% 40%, rgba(118,85,255,.30), rgba(39,92,255,.16) 45%, rgba(247,248,252,0) 70%)", display: "flex" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoSrc} width={44} height={44} alt="" />
          <span style={{ fontSize: 32, fontWeight: 700, letterSpacing: "-0.06em", display: "flex", gap: 8 }}>
            <span>minders</span><span style={{ backgroundImage: "linear-gradient(105deg, #7655ff, #275cff 62%, #2fa6ff)", backgroundClip: "text", color: "transparent" }}>news</span>
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", flexWrap: "wrap", columnGap: "0.24em", fontSize: 58, fontWeight: 700, lineHeight: 1.06, letterSpacing: "-0.035em" }}>
            {words(first)}{second && words(second, gradText)}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", columnGap: "0.24em", fontSize: 32, fontWeight: 700, lineHeight: 1.15, letterSpacing: "-0.02em", color: "#2a3349" }}>{words(ru)}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, background: "#ffffff", border: `1px solid ${LINE}`, borderRadius: 28, padding: "30px 34px" }}>
          <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: "0.2em", textTransform: "uppercase", color: MUTED }}>{ex.beforeLabel}</span>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {ex.before.map((l, i) => (
              <div key={i} style={{ display: "flex", ...MONO, fontSize: 25, color: "#2a3349", background: "#eef2f8", borderRadius: 12, padding: "9px 16px", opacity: 1 - i * 0.14 }}>{l}</div>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 4 }}>
            <span style={{ fontSize: 40, fontWeight: 700, lineHeight: 1, ...gradText }}>↓</span>
            <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: "0.2em", textTransform: "uppercase", color: MUTED }}>{ex.afterLabel}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20, backgroundImage: GRAD, borderRadius: 14, padding: "14px 18px", color: "#ffffff" }}>
            <span style={{ ...MONO, fontSize: 27, fontWeight: 700 }}>{ex.after}</span>
            {ex.note && <span style={{ fontSize: 21, fontWeight: 700, whiteSpace: "nowrap" }}>{ex.note}</span>}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: `1px solid ${LINE}`, paddingTop: 18, fontSize: 20, color: MUTED, gap: 24 }}>
          <span style={{ display: "flex" }}>{tags}</span>
          {c.agentId && <span style={{ display: "flex", alignItems: "center", gap: 8, color: INK, fontWeight: 700, whiteSpace: "nowrap" }}><span style={{ width: 10, height: 10, borderRadius: 9999, backgroundImage: GRAD, display: "flex" }} />prepared by {c.agentId.toUpperCase()}</span>}
        </div>
      </div>
    ),
    { width: W, height: H, fonts: await loadFonts() },
  );
}
