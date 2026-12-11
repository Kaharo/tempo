import { VOICE_EXAMPLES, VOICE_RULES } from "./voice";

/**
 * AIMos channel profiles. One article → one native draft per channel.
 * Mirrors content/CHANNEL_PROFILES.md in the AIMos project (v0.3).
 */
export type Channel = "linkedin" | "telegram" | "x";
export const CHANNELS: Channel[] = ["linkedin", "telegram", "x"];

export type ChannelProfile = {
  id: Channel;
  label: string;
  language: "en" | "ru" | "en-ru";
  /** Hard limit checked before saving. */
  maxChars: number;
  /** Target range the model is asked for. */
  targetChars: [number, number];
  image: { width: number; height: number };
  brief: string;
};

export const PROFILES: Record<Channel, ChannelProfile> = {
  linkedin: {
    // One analytical news post a day, EN then RU (A-005 shape, with depth: what it changes and for whom).
    id: "linkedin", label: "LinkedIn", language: "en-ru", maxChars: 3000, targetChars: [1900, 2700],
    // Square: portrait 4:5 gets cropped top and bottom in feed previews.
    image: { width: 1200, height: 1200 },
    brief: `LinkedIn analysis post of the day, written twice: first in English, then the same post in Russian. Readers are colleagues, AI practitioners and people who buy, build or regulate AI. They come for depth: what this changes and for whom — not a retelling of the news.
Return the parts separately (the code assembles the post and adds one "Sources:" line and the credit line once at the very end):
- "title_en": ≤ 9 words, two short halves — the fact, then the question or catch ("A million AI satellites approved. What's the cost?").
- "title_ru": the same headline in Russian, natural, not word-for-word ("Миллион ИИ-спутников одобрен. Какова цена?").
- "en": 850–1300 characters, short paragraphs (whole bilingual post must stay under 2,900 characters — cut context before cutting the example):
  1. The fact with the key number. Spell out every organisation or acronym on first mention and say in a few words what it does.
     If the topic is technical, explain it first in one plain sentence a smart non-engineer gets ("Logs are the diary every server keeps: …").
  2. One concrete example of what it does — show a tiny before → after ("a thousand lines like X become one template Y"). An illustrative example is fine if it is clearly an example and claims nothing new about the product.
  3. Context in one or two sentences: what is new compared with before, how big — claims as the organisation's or outlet's claims.
  4. The logic: why anyone is doing this now (the incentive, the constraint it solves) — skip if the example already shows it.
  5. "What it changes:" then 2–3 lines starting with "→ ", each one a concrete consequence for a named group (companies deploying AI, buyers and procurement teams, developers, regulators, competitors). Built on the article's analysis; conditional where it is a forecast; no time horizons the sources don't give.
  6. The turn: "However!" and what nobody has disclosed — concrete unknowns from the article.
  7. One closing line: what everyone seems to forget. An observation, not a joke, not a moral.
- "ru": the same post in Russian, adapted, not literal, 850–1300 characters; "Что это меняет:" with "→ " lines; the turn is «Однако!». Same facts, same order.
No emojis. No hashtags. No URLs. No "Sources" line, no credit line.`,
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

${p.id === "linkedin" ? `${VOICE_RULES}\n\n${VOICE_EXAMPLES}\n` : p.id === "x" ? "Tone for this channel: sharp, dry and factual — the edge comes from the facts, never from exaggeration.\n" : "Tone for this channel: a colleague sharing a useful find in the community chat — informative, plain, practical.\n"}
Hard rules:
- Use only facts present in the article's "Facts" and "Body". Keep every number, name and date exactly as given.
- Your "Interpretation" is your analysis: you may state a clear position built on it, but forecasts stay conditional ("if…") and get no time horizons the sources don't give. The Unknowns are often the real story — use them.
- The examples use first person because they are Kanat's own stories. Never invent his experiences, team, projects, meetings, experiments or reactions ("we tried", "my team", "мы с командой").
- No placeholders, no notes to the author, no square brackets. Do not write the credit line yourself.
- One post, one story. If your article covers two separate events (e.g. a company release and an unrelated research paper), say plainly that they are two different things and never attribute to one what the sources say about the other. An independent fact-checker compares your post with the original sources; a post that merges stories or changes a number is blocked.
- Banned: generic sentences that would fit any news story; clichés (${BANNED.slice(0, 12).join(", ")} and similar).
- Respect the character limit strictly.

Return ONLY a JSON object:
${p.id === "linkedin" ? `{
  "title_en": "…", "title_ru": "…", "en": "…", "ru": "…",
  "image": { "kicker": "2–4 words, English topic", "stat_value": null, "stat_label": null,
    "example": null or { "before_label": "≤ 3 words", "before": ["2–4 short raw inputs, ≤ 45 chars each"], "after_label": "≤ 3 words", "after": "what they become, ≤ 60 chars", "note": "≤ 8 words, e.g. the claimed gain" } }
}
For a technical topic, fill "example" with the same example as in the post — it is drawn as the card's infographic.` : `{
  "text": "the post, ready to publish",
  "image": {
    "kicker": "2–4 words: topic, in the post language",
    "headline": "≤ 12 words, the fact, in the post language",
    "stat_value": "one number copied exactly from the facts, or null",
    "stat_label": "≤ 7 words explaining the number, or null"
  }
}`}`;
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
  const user = `CHANNEL: ${p.label} · language ${p.language.toUpperCase()} · ${p.id === "linkedin" ? "English part 850–1250 characters, Russian part 850–1300" : `target ${p.targetChars[0]}–${p.targetChars[1]} characters · hard limit ${p.maxChars - SIGNATURE_ROOM} (the credit line is added after)`}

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

/** A worked example drawn on the card: a few raw inputs → what they become. Illustrative, labelled as such. */
export type CardExample = { beforeLabel: string; before: string[]; afterLabel: string; after: string; note?: string | null };
export type ImageSpec = { kicker: string; headline: string; statValue: string | null; statLabel: string | null; /** Second-language headline (bilingual LinkedIn card). */ headlineAlt?: string | null; example?: CardExample | null };

/** Validates the model's example block: short lines only, otherwise no example. */
export function cleanExample(raw: unknown): CardExample | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const before = Array.isArray(r.before) ? r.before.map((x) => str(x, 60)).filter(Boolean).slice(0, 4) : [];
  const after = str(r.after, 70);
  if (before.length < 2 || !after) return null;
  return { beforeLabel: str(r.before_label, 30) || "Before", before, afterLabel: str(r.after_label, 30) || "After", after, note: str(r.note, 60) || null };
}

export type LinkedInParts = { title_en: string; title_ru: string; en: string; ru: string };
const CYR = /[А-Яа-яЁё]/;
const sourcesLine = (src: DraftSource) => `Sources: ${[...new Set(src.citations.map((c) => c.publisher.replace(/ — .*$/, "").replace(/\s*\(.*$/, "").trim()))].join(" · ")}`;

/** Bilingual LinkedIn post: title, English, separator, Russian, one Sources line. The credit line is appended by the caller. */
export function assembleLinkedIn(x: LinkedInParts, src: DraftSource) {
  return `${x.title_en.trim()}\n\n${x.en.trim()}\n\n—\n\n${x.ru.trim()}\n\n${sourcesLine(src)}`;
}

/** Rules for the bilingual LinkedIn parts. */
export function checkLinkedInParts(x: Partial<Record<keyof LinkedInParts, unknown>>): string[] {
  const e: string[] = [];
  for (const k of ["title_en", "title_ru", "en", "ru"] as const) if (typeof x[k] !== "string" || !(x[k] as string).trim()) e.push(`missing "${k}"`);
  if (e.length) return e;
  const p = x as LinkedInParts;
  if (CYR.test(p.en) || CYR.test(p.title_en)) e.push("English part contains Russian text");
  if (!CYR.test(p.ru) || !CYR.test(p.title_ru)) e.push("Russian part is not in Russian");
  if (p.title_en.split(/\s+/).length > 11) e.push("title_en is longer than 11 words");
  for (const [k, v, min, max] of [["en", p.en, 600, 1350], ["ru", p.ru, 600, 1450]] as const) {
    if (v.length < min || v.length > max) e.push(`"${k}" is ${v.length} characters; keep it ${min}–${max}`);
  }
  const all = Object.values(p).join("\n");
  if (/\p{Extended_Pictographic}/u.test(all)) e.push("no emojis in the LinkedIn post");
  if (/^\s*(sources|источники)\s*:/im.test(all)) e.push("do not write the Sources line; it is added automatically");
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

/** Keeps the stat only if its number is really in the article facts/body. */
export function cleanImage(raw: Partial<{ kicker: unknown; headline: unknown; stat_value: unknown; stat_label: unknown }> | undefined, src: DraftSource, p: ChannelProfile): ImageSpec {
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const headline = str(raw?.headline, 110) || src.headline;
  let statValue: string | null = str(raw?.stat_value, 24) || null;
  const pool = digits([...src.facts, ...src.body].join(" "));
  const all = [...src.facts, ...src.body].join(" ");
  if (statValue && !(all.includes(statValue) || (digits(statValue).length >= 2 && pool.includes(digits(statValue))))) statValue = null;
  return { kicker: str(raw?.kicker, 40) || (p.language === "ru" ? src.section : "AI Radar"), headline, statValue, statLabel: statValue ? str(raw?.stat_label, 60) || null : null };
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
  return { text, image: { kicker: src.section, headline: src.headline, statValue: null, statLabel: null } };
}

export function shareUrl(channel: Channel, text: string, url?: string) {
  const t = encodeURIComponent(text);
  if (channel === "telegram") return `https://t.me/share/url?url=${encodeURIComponent(url ?? "")}&text=${t}`;
  if (channel === "linkedin") return `https://www.linkedin.com/feed/?shareActive=true&text=${t}`;
  return `https://x.com/intent/post?text=${t}`;
}
