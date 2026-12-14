import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { PROFILES, type Channel, type ImageSpec } from "./channels";
import { MARK_RATIO, MARK_SRC } from "./mark";

const FONT_DIR = path.join(process.cwd(), "node_modules/@fontsource/onest/files");
let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 700; style: "normal" }[]> | null = null;
const loadFonts = () => (fonts ??= Promise.all(
  (["latin", "cyrillic"] as const).flatMap((sub) => ([400, 700] as const).map(async (weight) => ({
    name: sub === "latin" ? "Onest" : "Onest Cyrillic", weight, style: "normal" as const, data: await readFile(path.join(FONT_DIR, `onest-${sub}-${weight}-normal.woff`)),
  }))),
));

export type CardInput = { channel: string; language: string; image: ImageSpec; dateIso: string; publishers: string[]; agentId?: string | null };

const INK = "#0b1020", MUTED = "#565f76", PAPER = "#f7f8fc", DOT = "#d3d9e8";
// The three colours of the minders mark, left to right.
const C = ["#7851f4", "#405af5", "#239df0"];
const GRAD = `linear-gradient(100deg, ${C[0]} 0%, ${C[1]} 55%, #1f8fe0 100%)`;
const gradText = { backgroundImage: GRAD, backgroundClip: "text", color: "transparent" } as const;
const tone = (i: number, n: number) => C[Math.min(2, Math.floor((i / Math.max(1, n)) * 3))];
/** Average glyph width of bold Onest with tight tracking, in em (measured on the approved card). */
const EM = 0.53;

/**
 * Post card, the approved minders News standard (11 Dec 2026):
 * mark + "news" · the title across the full width · one graphic the eye gets at once · footnote and editor credit.
 * Graphic: a 10×10 dot grid next to one key figure, or rows of dots for a comparison of shares.
 */
export async function renderCard(c: CardInput) {
  const p = PROFILES[c.channel as Channel] ?? PROFILES.linkedin;
  const { width: W, height: H } = p.image;
  const wide = W / H > 1.3;
  const u = wide ? H / 900 : W / 1200;
  const px = (n: number) => Math.round(n * u);
  const pad = px(wide ? 72 : 96);
  const inner = W - pad * 2;
  const img = c.image;
  const fig = img.figure ?? null;
  const cmp = !fig && img.compare && img.compare.items.length >= 2 ? img.compare : null;
  const note = (fig?.note ?? cmp?.note ?? "").trim();
  const plain = !fig && !cmp;

  // Title: one line across the block when it fits, otherwise wrapped word by word.
  const title = img.headline.trim();
  const oneLine = inner / (title.length * EM);
  const maxTitle = px(plain ? 96 : 76);
  const titleSize = oneLine >= px(56) ? Math.min(maxTitle, Math.floor(oneLine)) : px(plain ? 84 : 62);
  const titleWraps = oneLine < px(56);

  // Figure block: its height drives the dot grid, so both blocks are equally tall.
  const small = px(34);
  const ratio = fig?.ratio ?? null;
  const hasGrid = !!fig && ((fig.share !== null && fig.dots !== null) || !!ratio);
  const gridMax = px(wide ? 300 : 350);
  const textCol = hasGrid ? inner - gridMax - px(72) : inner;
  const valueSize = fig ? Math.min(px(wide ? 210 : 250), Math.floor(textCol / (fig.value.length * 0.66))) : 0;
  const blockH = Math.round(small * 1.2) * 2 + px(14) + valueSize;
  // A percentage is a 10×10 grid; "4 из 8" is its own small grid of large dots.
  const cols = ratio ? (ratio.m <= 5 ? ratio.m : Math.ceil(ratio.m / (ratio.m <= 10 ? 2 : 4))) : 10;
  const rows = ratio ? Math.ceil(ratio.m / cols) : 10;
  const D = Math.floor(Math.min(gridMax / (cols * 1.44 - 0.44), Math.min(gridMax, blockH) / (rows * 1.44 - 0.44), px(84)));
  const G = Math.round(D * 0.44);
  const cells = ratio ? ratio.m : 100;
  const colored = fig && fig.share !== null ? (fig.dots === "removed" ? 100 - fig.share : fig.share) : 0;
  const isOn = (i: number) => (ratio ? i < ratio.n : fig?.dots === "removed" ? i >= 100 - colored : i < colored);

  // Comparison rows: 25 dots per row, each dot is 4% (at least one dot).
  const cd = Math.floor((inner - px(250)) / 25 / 1.45);
  const cg = Math.round(cd * 0.45);

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", justifyContent: "space-between", background: PAPER, color: INK, fontFamily: "Onest, Onest Cyrillic", padding: pad }}>
        <div style={{ display: "flex", alignItems: "center", gap: px(14) }}>
          {/* The mark is as tall as the lowercase letters next to it, never larger. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={MARK_SRC} width={Math.round(px(40) * MARK_RATIO)} height={px(40)} alt="" />
          <span style={{ fontSize: px(74), fontWeight: 700, lineHeight: 1, letterSpacing: "-0.05em", marginTop: -px(12), paddingRight: px(6), ...gradText }}>news</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: px(cmp ? 56 : 72) }}>
          <div style={{ display: "flex", flexWrap: "wrap", columnGap: "0.24em", fontSize: titleSize, fontWeight: 700, lineHeight: 1.06, letterSpacing: "-0.035em", whiteSpace: titleWraps ? "normal" : "nowrap" }}>
            {titleWraps ? title.split(/\s+/).map((w, i) => <span key={i} style={{ whiteSpace: "nowrap" }}>{w}</span>) : title}
          </div>

          {fig && (
            <div style={{ display: "flex", justifyContent: hasGrid && !wide ? "space-between" : "flex-start", gap: wide ? px(110) : 0, alignItems: "center" }}>
              {hasGrid && (
                <div style={{ display: "flex", flexWrap: "wrap", width: cols * D + (cols - 1) * G, gap: G }}>
                  {Array.from({ length: cells }, (_, i) => (
                    <div key={i} style={{ display: "flex", width: D, height: D, borderRadius: 9999, background: isOn(i) ? (ratio ? tone(i, ratio.n) : tone(fig.dots === "removed" ? i - (100 - colored) : i % 10, fig.dots === "removed" ? colored : 10)) : DOT }} />
                  ))}
                </div>
              )}
              <div style={{ display: "flex", flexDirection: "column", maxWidth: textCol }}>
                <span style={{ fontSize: small, color: MUTED }}>{fig.lead}</span>
                <span style={{ fontSize: valueSize, fontWeight: 700, lineHeight: 1, letterSpacing: "-0.055em", marginLeft: -px(8), marginTop: px(4), paddingRight: px(16), ...gradText }}>{fig.value}</span>
                <span style={{ fontSize: small, color: MUTED, marginTop: px(10) }}>{fig.tail}{note ? "*" : ""}</span>
              </div>
            </div>
          )}

          {cmp && (
            <div style={{ display: "flex", flexDirection: "column", gap: px(cmp.items.length > 3 ? 30 : 44) }}>
              {cmp.items.map((it, r) => (
                <div key={r} style={{ display: "flex", alignItems: "center" }}>
                  <span style={{ width: px(250), fontSize: px(cmp.items.length > 3 ? 78 : 92), fontWeight: 700, lineHeight: 1, letterSpacing: "-0.05em", color: r === 0 ? C[1] : INK }}>{it.value}</span>
                  <div style={{ display: "flex", flexDirection: "column", gap: px(14) }}>
                    <span style={{ fontSize: px(30), color: r === 0 ? INK : MUTED, fontWeight: r === 0 ? 700 : 400 }}>{it.label}{note && r === 0 ? "*" : ""}</span>
                    <div style={{ display: "flex", gap: cg }}>
                      {Array.from({ length: 25 }, (_, i) => (
                        <div key={i} style={{ display: "flex", width: cd, height: cd, borderRadius: 9999, background: i < Math.max(1, Math.round(it.share / 4)) ? tone(i, 25) : DOT }} />
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: px(32), fontSize: px(23), color: MUTED }}>
          <span style={{ display: "flex", maxWidth: "80%", lineHeight: 1.35 }}>{note ? `* ${note}` : ""}</span>
          {c.agentId && <span style={{ whiteSpace: "nowrap" }}>created by {c.agentId.toUpperCase()}</span>}
        </div>
      </div>
    ),
    { width: W, height: H, fonts: await loadFonts() },
  );
}
