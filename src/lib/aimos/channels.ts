import { NEWS_EXAMPLE, NEWS_RULES } from "./voice";

/**
 * AIMos channel profiles. One article → one native draft per channel.
 * Mirrors content/CHANNEL_PROFILES.md in the AIMos project (v0.3).
 */
export type Channel = "linkedin" | "telegram" | "x";
export const CHANNELS: Channel[] = ["linkedin", "telegram", "x"];

export type ChannelProfile = {
  id: Channel;
  label: string;
  language: "en" | "ru";
  /** Hard limit checked before saving. */
  maxChars: number;
  /** Target range the model is asked for. */
  targetChars: [number, number];
  image: { width: number; height: number };
  brief: string;
};

export const PROFILES: Record<Channel, ChannelProfile> = {
  linkedin: {
    // The approved standard (11 Dec 2026, ORBIX «ИИ научили разбирать логи»): one explanatory news post a day, Russian only.
    id: "linkedin", label: "LinkedIn", language: "ru", maxChars: 3000, targetChars: [1500, 2300],
    // Square: portrait 4:5 gets cropped top and bottom in feed previews.
    image: { width: 1200, height: 1200 },
    brief: `LinkedIn news post of the day, in Russian only. Readers are mixed: curious non-engineers who want to understand the technology (think Popular Mechanics / Popular Science — it must never read like voodoo), and strong engineers who treat the post as news and want pointers to go and look for themselves.
Return the parts separately (the code adds the "Подробнее:" links, one "Sources:" line and the credit line):
- "title": ≤ 10 words, the fact stated plainly; a colon and a short second half is fine ("ИИ научили разбирать логи: две работы за одну неделю"). No question, no teaser.
- "text": 1,300–2,200 characters of short paragraphs, in this order:
  1. The basics in everyday words: what the thing is, with a comparison a non-engineer gets ("Логи — это дневник сервера…").
  2. How it is done today and where that stops working.
  3. What is new: who published or released what, and when. Explain how it works with one concrete example (a tiny before → after). An illustrative example is fine if it is clearly an example and claims nothing new about the product.
  4. The numbers, attributed ("По данным авторов, …"). Every technical term or metric is explained in the same sentence or the next one — including what the number means in practice.
  5. Who the company or team is: one sentence on what they were known for before this.
  6. One paragraph starting "Что стоит учитывать:" — the limits and what is not confirmed (self-reported results, research-only status, what the sources do not disclose).
- "links": 1–3 items { "label": "what it is, 2–5 words (Статья ATLAS, Релиз Grafana O11y-1 Flash)", "ref": the number of the source in the Sources list }. Primary sources first.
Professional, calm tone. No «Однако!», no rhetorical turns, no closing quip or moral, no «Кто хочет глубже», no first person. No emojis, no hashtags, no URLs in the text, no "Sources" line, no credit line.`,
  },
  telegram: {
    // For the minders community chat (AI builders in Astana), posted by the bot after the owner's 👍.
    id: "telegram", label: "Telegram", language: "ru", maxChars: 1000, targetChars: [400, 800],
    image: { width: 1280, height: 1280 },
    brief: `Новость для чата сообщества minders — инженеры, продакты и фаундеры в Астане, которые сами строят с AI. Пишите так, как коллега делится находкой в чате: по-русски, просто и по делу, без шуток ради шуток, без эмодзи, без канцелярита. Цель — чтобы новость захотелось переслать или обсудить.
До 950 знаков вместе со ссылкой (идёт подписью к картинке; подпись редактора добавится после).
Форма:
1. Первая строка — суть: что вышло или что произошло, с названием и главной цифрой. Аббревиатуры расшифровать.
   Если тема техническая — сразу одно простое объяснение и маленький пример «было → стало» (иллюстрация, без новых фактов о продукте).
2. «Что это значит для тех, кто строит с AI:» — 1–2 предложения практического смысла: что теперь можно сделать, что подешевело, что сломалось, какой риск появился. Только из статьи.
3. Если в статье есть то, что можно посмотреть или попробовать (релиз, открытая модель, инструмент, исследование, разбор инцидента) — строка «Что посмотреть: …» коротко.
4. Если важное не раскрыто — «Не раскрыто: …» одним предложением.
5. Последняя строка: «Источник: » + один URL первоисточника из списка.
Никаких плейсхолдеров, квадратных скобок, ссылок вида [1], хэштегов, markdown-разметки.`,
  },
  x: {
    id: "x", label: "X", language: "en", maxChars: 280, targetChars: [120, 235],
    image: { width: 1600, height: 900 },
    brief: `Post for X in English with an edge. Max 235 characters (a credit line is added after).
Lead with the sharpest thing in the story — a surprising number, a contrast, an irony or a quiet catch — and land it in the second sentence. Shape: "<the fact with its number>. <the twist: what doesn't add up, what nobody said, the consequence people will feel>."
Dry wit is welcome when it comes straight from the facts; one short question is allowed only as the catch at the end. Never invent, never exaggerate, no hype words, no emojis, no hashtags, no "BREAKING".
Style only (do not reuse facts): "SpaceX just got permission for up to 1,000,000 AI satellites. The cost of a teraflop in orbit? Not in the filing." · "OpenAI let agents pay on your behalf. The liability, it seems, stays with you."
No URL — a post with a link costs much more on the X API.`,
  },
};

const IMAGE_SHAPE = `{ "headline": "…", "figure": null or { "lead": "≤ 30 chars", "value": "98%", "tail": "≤ 30 chars", "dots": "removed" | "share" | null, "note": "…" or null }, "compare": null or { "items": [{ "value": "30%", "label": "…" }], "note": "…" or null } }`;

export const BANNED = [
  // EN
  "game-changer", "game changer", "revolutionary", "unprecedented", "paradigm shift", "in today's world", "it's worth noting",
  "the stakes are high", "stakes are rising", "new reality", "landscape", "delve", "buckle up", "here's why", "let that sink in",
  // RU (from N4U[42] writing guidelines)
  "революцион", "беспрецедент", "время покажет", "не секрет, что", "в современном мире", "играет ключевую роль", "ставки растут",
  "становится инструментом", "меняет правила игры", "новая реальность", "это сигнал", "стоит отметить", "важно понимать", "таким образом",
];

export type DraftSource = { headline: string; dek: string | null; body: string[]; facts: string[]; interpretation: string[]; uncertainties: string[]; citations: { ref: number; publisher: string; title: string; url: string; publishedAt: string | null }[]; editor: string; section: string; editionDate: string; editorBrief?: string; /** The channel editor's angle for this channel (why this story was picked here). */ angle?: string };

export type Learning = { edits: { before: string; after: string }[]; published: string[]; rejected?: string[] };

/** Credit line under every post: the N4U[42] editor whose article the post is built on. */
export const signature = (agentId: string) => `prepared by ${agentId.toUpperCase()} · #mindersNews`;
/** Room the signature takes (two newlines + the longest editor name). */
export const SIGNATURE_ROOM = 2 + signature("MERIDIAN").length; // longest editor name

export function buildPrompt(p: ChannelProfile, src: DraftSource, learn: Learning = { edits: [], published: [] }) {
  const system = `You are ${src.editor}, an editor of the N4U[42] newsroom at minders News. You write a ready-to-publish post for ONE channel of Kanat (Kana), an AI and digital-transformation practitioner in Astana who runs the minders AI community.
The post goes out under his account exactly as you write it, with a credit line "prepared by ${src.editor}" added automatically. So: write in his minders voice, build it on your own verified article, and never leave anything for him to fill in.

${p.id === "linkedin" ? `${NEWS_RULES}\n\n${NEWS_EXAMPLE}\n` : p.id === "x" ? "Tone for this channel: sharp, dry and factual — the edge comes from the facts, never from exaggeration.\n" : "Tone for this channel: a colleague sharing a useful find in the community chat — informative, plain, practical.\n"}
Hard rules:
- Use only facts present in the article's "Facts" and "Body". Keep every number, name and date exactly as given.
- Your "Interpretation" is your analysis: you may state a clear position built on it, but forecasts stay conditional ("if…") and get no time horizons the sources don't give. The Unknowns are often the real story — use them.
- The examples use first person because they are Kanat's own stories. Never invent his experiences, team, projects, meetings, experiments or reactions ("we tried", "my team", "мы с командой").
- No placeholders, no notes to the author, no square brackets. Do not write the credit line yourself.
- One post, one story. If your article covers two separate events (e.g. a company release and an unrelated research paper), say plainly that they are two different things and never attribute to one what the sources say about the other. An independent fact-checker compares your post with the original sources; a post that merges stories or changes a number is blocked.
- Banned: generic sentences that would fit any news story; clichés (${BANNED.slice(0, 12).join(", ")} and similar).
- Respect the character limit strictly.

Return ONLY a JSON object:
${p.id === "linkedin" ? `{ "title": "…", "text": "…", "links": [{ "label": "…", "ref": 1 }], "image": ${IMAGE_SHAPE} }` : `{ "text": "the post, ready to publish", "image": ${IMAGE_SHAPE} }`}

THE CARD (the picture of the post — a reader must get it at a glance; it carries ONE idea, never a wall of text):
- "headline": the title for the card, ≤ 26 characters so it stays on one line, in the post language ("ИИ научили разбирать логи").
- Use "figure" when the story has one key number. It is read as one phrase: lead / value / tail — "Объём логов сократился на" / "98%" / "после сворачивания в шаблоны". Write "сократился на 98%", never "−98%". "dots": "removed" when the number is a reduction (98% removed, 2 dots stay), "share" when it is a part of a whole, null when it is not a percentage. A count out of a small total is written "4 из 8" ("4 of 8" in English) and is drawn as 8 dots with 4 in colour.
- Use "compare" instead when the story is a comparison of shares (30% do X, 70% do Y, 1% do Z): 2–4 items, each with a percentage and a label of ≤ 6 words.
- "note": how a journalist attributes a number that the source reports about itself — "По заявлению авторов исследования ATLAS (arXiv, декабрь 2026)", "По данным опроса …". Null if the number is an official fact.
- Every number is copied exactly from the article. No number in the article → "figure": null and "compare": null.`;
  const cits = src.citations.map((c) => `[${c.ref}] ${c.publisher} — ${c.title} — ${c.url}${c.publishedAt ? ` (${c.publishedAt.slice(0, 10)})` : ""}`).join("\n");
  const edits = learn.edits.length ? `
# HOW KANAT CORRECTS POSTS (most recent first) — learn his preferences from the difference and apply them
${learn.edits.map((e, i) => `## Edit ${i + 1}\nBEFORE:\n${e.before}\nAFTER (his version):\n${e.after}`).join("\n\n")}
` : "";
  const published = learn.published.length ? `
# POSTS HE PUBLISHED ON THIS CHANNEL (his final versions — the closest reference for tone and length)
${learn.published.map((t, i) => `## ${i + 1}\n${t}`).join("\n\n")}
` : "";
  const rejected = learn.rejected?.length ? `
# POSTS HE DID NOT RECOMMEND ON THIS CHANNEL (avoid what made them weak)
${learn.rejected.map((t, i) => `## ${i + 1}\n${t}`).join("\n\n")}
` : "";
  const user = `CHANNEL: ${p.label} · language ${p.language.toUpperCase()} · ${p.id === "linkedin" ? "text 1,300–2,200 characters (links, Sources and the credit line are added after)" : `target ${p.targetChars[0]}–${p.targetChars[1]} characters · hard limit ${p.maxChars - SIGNATURE_ROOM} (the credit line is added after)`}

${p.brief}
${src.angle ? `\n# ANGLE FOR THIS CHANNEL (chosen by the channel editor — build the post around it)\n${src.angle.trim()}\n` : ""}${src.editorBrief ? `\n# ${src.editor}'S OWN FORMAT FOR THIS KIND OF POST (applies on top of the channel shape)\n${src.editorBrief.trim()}\n` : ""}${edits}${published}${rejected}
# YOUR ARTICLE (${src.editor}, section ${src.section}, edition ${src.editionDate}; original language Russian)
Headline: ${src.headline}
Dek: ${src.dek ?? ""}

Body:
${src.body.join("\n\n")}

Facts:
${src.facts.map((f) => `- ${f}`).join("\n")}

Interpretation (your analysis):
${src.interpretation.map((f) => `- ${f}`).join("\n")}

Unknowns:
${src.uncertainties.map((f) => `- ${f}`).join("\n")}

Sources:
${cits}`;
  return { system, user };
}

/** One key number, read as a phrase: lead / value / tail. `share` is set for a percentage and drives the 10×10 dot grid. */
export type CardFigure = { lead: string; value: string; tail: string; share: number | null; dots: "removed" | "share" | null; note: string | null; /** "4 из 8" / "4 of 8": drawn as 8 dots with 4 in colour. */ ratio?: { n: number; m: number } | null };
/** A comparison of shares: rows of dots, one row per value. */
export type CardCompare = { items: { value: string; label: string; share: number }[]; note: string | null };
export type ImageSpec = {
  kicker: string; headline: string; figure?: CardFigure | null; compare?: CardCompare | null;
  /** Legacy fields of cards made before the 11 Dec 2026 standard; no longer drawn. */
  statValue?: string | null; statLabel?: string | null; headlineAlt?: string | null; example?: unknown;
};

export type LinkedInParts = { title: string; text: string; links: { label: string; ref: number }[] };
const CYR = /[А-Яа-яЁё]/;
const sourcesLine = (src: DraftSource) => `Sources: ${[...new Set(src.citations.map((c) => c.publisher.replace(/ — .*$/, "").replace(/\s*\(.*$/, "").trim()))].join(" · ")}`;

/** "Подробнее:" block — labels from the editor, URLs only from the article's own citations. */
export function moreLinks(links: LinkedInParts["links"], src: DraftSource) {
  const seen = new Set<string>();
  const rows = links.flatMap((l) => {
    const c = src.citations.find((x) => x.ref === l.ref);
    if (!c || seen.has(c.url)) return [];
    seen.add(c.url);
    return [`${l.label.trim().replace(/[.:—-]+$/, "")} — ${c.url}`];
  }).slice(0, 3);
  return rows.length ? `Подробнее:\n${rows.join("\n")}` : "";
}

/** LinkedIn post: title, text, "Подробнее:" links, one Sources line. The credit line is appended by the caller. */
export function assembleLinkedIn(x: LinkedInParts, src: DraftSource) {
  return [x.title.trim(), x.text.trim(), moreLinks(x.links, src), sourcesLine(src)].filter(Boolean).join("\n\n");
}

/** Rules for the LinkedIn parts (the approved standard). */
export function checkLinkedInParts(x: Partial<Record<keyof LinkedInParts, unknown>>, src?: DraftSource): string[] {
  const e: string[] = [];
  for (const k of ["title", "text"] as const) if (typeof x[k] !== "string" || !(x[k] as string).trim()) e.push(`missing "${k}"`);
  if (e.length) return e;
  const p = x as LinkedInParts;
  if (!CYR.test(p.text) || !CYR.test(p.title)) e.push("the post must be in Russian");
  if (p.title.split(/\s+/).length > 12) e.push("title is longer than 12 words");
  if (p.text.length < 1000 || p.text.length > 2350) e.push(`"text" is ${p.text.length} characters; keep it 1300–2200`);
  const all = `${p.title}\n${p.text}`;
  if (/\p{Extended_Pictographic}/u.test(all)) e.push("no emojis in the LinkedIn post");
  if (/^\s*(sources|источники)\s*:/im.test(all)) e.push("do not write the Sources line; it is added automatically");
  if (/^\s*подробнее\s*:/im.test(all) || /https?:\/\//.test(all)) e.push("no links in the text; give them in \"links\"");
  if (/однако\s*!/i.test(all)) e.push("no «Однако!» — professional tone, no rhetorical turns");
  if (/кто хочет (глубже|подробнее)/i.test(all)) e.push("no «Кто хочет глубже» — the links block is added automatically");
  if (!/что стоит учитывать\s*:/i.test(p.text)) e.push("missing the «Что стоит учитывать:» paragraph");
  const links = Array.isArray(p.links) ? p.links.filter((l) => l && typeof l.label === "string" && l.label.trim() && Number.isInteger(l.ref)) : [];
  if (!links.length) e.push("give 1–3 \"links\" to the primary sources");
  else if (src && !links.some((l) => src.citations.some((c) => c.ref === l.ref))) e.push("\"links\" must use ref numbers from the Sources list");
  return e;
}

const digits = (s: string) => s.replace(/[^\d]/g, "");

/** Checks a generated post against the channel rules. Returns blocking errors. */
export function checkPost(p: ChannelProfile, text: string, src: DraftSource): string[] {
  const errors: string[] = [];
  const t = text.trim();
  if (!t) errors.push("empty text");
  const limit = p.maxChars - SIGNATURE_ROOM;
  if (t.length > limit) errors.push(`text is ${t.length} characters; limit is ${limit}`);
  if (/\[(\d+|ваш|your|комментар|author|todo)/i.test(t)) errors.push("contains a placeholder or citation marker in square brackets");
  const low = t.toLowerCase();
  for (const b of BANNED) if (low.includes(b)) errors.push(`banned phrase: "${b}"`);
  if (/(мы с командой|наша команда|в нашем проекте|у нас в проекте|my team|our team|we built|we tried|in our project)/i.test(t)) errors.push("invented personal experience of the author");
  if (/prepared by|#mindersNews/i.test(t)) errors.push("do not write the credit line; it is added automatically");
  if (/^[ \t]*(?:[-–—•*]|\d+[.)])[ \t]+\S/m.test(t)) errors.push("no bullet or numbered lists — write short paragraphs");
  const grin = (t.match(/😁/g) ?? []).length;
  const maxGrin = 0;
  if (grin > maxGrin) errors.push(`😁 used ${grin} times; limit for ${p.label} is ${maxGrin}`);
  const other = t.replace(/😁/g, "").match(/\p{Extended_Pictographic}/gu);
  if (other) errors.push(`only 😁 is allowed, found ${[...new Set(other)].join(" ")}`);
  if (/#[\p{L}\d_]+/u.test(t.replace(/https?:\/\/\S+/g, ""))) errors.push("no hashtags");
  const urls = t.match(/https?:\/\/\S+/g) ?? [];
  const known = new Set(src.citations.map((c) => c.url));
  for (const u of urls) if (!known.has(u.replace(/[).,»]+$/, ""))) errors.push(`URL not in the article sources: ${u}`);
  if (p.id === "telegram" && urls.length === 0) errors.push("Telegram post needs the source URL on the last line");
  if (p.id === "x" && urls.length) errors.push("X post must not contain a URL");
  return errors;
}

const inArticle = (value: string, src: DraftSource) => {
  const all = [...src.facts, ...src.body].join(" ");
  const d = digits(value);
  return !!d && (all.includes(value) || digits(all).includes(d));
};
const pct = (v: string) => { const m = v.match(/^(\d{1,3})(?:[.,]\d+)?\s?%$/); const n = m ? Number(m[1]) : NaN; return n >= 1 && n <= 99 ? n : null; };
const ratioOf = (v: string) => { const m = v.match(/^(\d{1,2})\s(?:из|of)\s(\d{1,2})$/i); const n = m ? Number(m[1]) : NaN, t = m ? Number(m[2]) : NaN; return m && t >= 2 && t <= 20 && n >= 0 && n <= t ? { n, m: t } : null; };
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Card spec from the model's answer. A number stays only if it is really in the article; "−98%" becomes "98%". */
export function cleanImage(raw: Record<string, unknown> | undefined, src: DraftSource, p: ChannelProfile): ImageSpec {
  const r = raw ?? {};
  const spec: ImageSpec = { kicker: str(r.kicker, 40) || (p.language === "ru" ? src.section : "AI Radar"), headline: str(r.headline, 110) || src.headline, figure: null, compare: null };
  const f = (r.figure ?? null) as Record<string, unknown> | null;
  if (f) {
    const value = str(f.value, 12).replace(/^[−–-]\s*/, "");
    if (value && inArticle(value, src)) {
      const share = pct(value);
      const dots = share === null ? null : f.dots === "removed" ? "removed" : "share";
      spec.figure = { lead: str(f.lead, 34), value, tail: str(f.tail, 34), share, dots, note: str(f.note, 90).replace(/^\*\s*/, "") || null, ratio: ratioOf(value) };
    }
  }
  const c = (r.compare ?? null) as Record<string, unknown> | null;
  if (!spec.figure && c && Array.isArray(c.items)) {
    const items = c.items.flatMap((it) => {
      const o = (it ?? {}) as Record<string, unknown>;
      const value = str(o.value, 8); const share = pct(value); const label = str(o.label, 44);
      return share !== null && label && inArticle(value, src) ? [{ value, label, share }] : [];
    }).slice(0, 4);
    if (items.length >= 2) spec.compare = { items, note: str(c.note, 90).replace(/^\*\s*/, "") || null };
  }
  return spec;
}

/** Used when no model is available: a factual draft from the article, nothing invented. */
export function templatePost(p: ChannelProfile, src: DraftSource): { text: string; image: ImageSpec } {
  const first = src.citations[0];
  const lines: string[] = [];
  if (p.id === "x") {
    const s = `${src.headline}. ${src.uncertainties[0] ?? ""}`.trim();
    lines.push(s.length > 235 ? s.slice(0, 232).replace(/\s+\S*$/, "") + "…" : s);
  } else if (p.id === "telegram") {
    lines.push(src.headline + ".");
    if (src.dek) lines.push("", src.dek);
    if (src.uncertainties[0]) lines.push("", `Чего пока никто не сказал: ${src.uncertainties[0].replace(/^./, (c) => c.toLowerCase())}`);
    if (first) lines.push("", `Источник: ${first.url}`);
  } else {
    lines.push(src.headline + ".");
    if (src.dek) lines.push("", src.dek);
    if (src.uncertainties[0]) lines.push("", `Чего пока никто не сказал: ${src.uncertainties[0].replace(/^./, (c) => c.toLowerCase())}`);
    lines.push("", sourcesLine(src));
  }
  let text = lines.join("\n").trim();
  if (text.length > p.maxChars - SIGNATURE_ROOM) text = text.slice(0, p.maxChars - SIGNATURE_ROOM - 1).replace(/\s+\S*$/, "") + "…";
  return { text, image: { kicker: src.section, headline: src.headline, figure: null, compare: null } };
}

export function shareUrl(channel: Channel, text: string, url?: string) {
  const t = encodeURIComponent(text);
  if (channel === "telegram") return `https://t.me/share/url?url=${encodeURIComponent(url ?? "")}&text=${t}`;
  if (channel === "linkedin") return `https://www.linkedin.com/feed/?shareActive=true&text=${t}`;
  return `https://x.com/intent/post?text=${t}`;
}
