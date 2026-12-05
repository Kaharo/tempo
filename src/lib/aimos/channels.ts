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
    // News of the day: one bilingual post (EN, then RU) — the owner's format approved on 2026-11-30 (FCC / Starmind, A-005).
    id: "linkedin", label: "LinkedIn", language: "en-ru", maxChars: 3000, targetChars: [1100, 1900],
    // Square: portrait 4:5 gets cropped top and bottom in feed previews.
    image: { width: 1200, height: 1200 },
    brief: `LinkedIn news post of the day, written twice: first in English, then the same post in Russian. Short and interesting, like example A-005. Readers are colleagues and AI practitioners.
Return the parts separately (the code assembles the post and adds one "Sources:" line and the credit line once at the very end):
- "title_en": the headline, ≤ 9 words, two short halves — the fact, then the question or catch ("A million AI satellites approved. What's the cost?").
- "title_ru": the same headline in Russian, natural, not word-for-word ("Миллион ИИ-спутников одобрен. Какова цена?").
- "en": 4–5 short paragraphs, 380–750 characters in total:
  1. The fact with the key number. Spell out every organisation or acronym on first mention and say in a few words what it does ("The US Federal Communications Commission (FCC), the regulator that licenses satellites and spectrum, …").
  2. One or two facts that make it concrete (what's new, how big) — claims as the organisation's or outlet's claims.
  3. The logic in plain words: why anyone is doing this ("The pitch makes sense: …").
  4. The turn: "However!" and what nobody has disclosed — concrete unknowns from the article.
  5. One closing line: what everyone seems to forget (the price, the risk, the missing detail). A short observation, not a joke, not a moral.
- "ru": the same post in Russian, adapted, not a literal translation; the turn is «Однако!». Same facts, same order. Acronyms spelled out in Russian on first mention («Федеральная комиссия по связи США (FCC) — регулятор, который…»).
No emojis. No hashtags. No URLs. No "Sources" line, no credit line — they are added after.`,
  },
  telegram: {
    // News for the minders community chat, posted by the bot as soon as the owner taps "Recommend".
    id: "telegram", label: "Telegram", language: "ru", maxChars: 1000, targetChars: [350, 750],
    image: { width: 1280, height: 1280 },
    brief: `Короткая AI-новость для чата сообщества minders на русском. Тон — информативный, как у новостной ленты: факты, без шуток, без оценок, без эмодзи, без вопросов к читателям. Публикует бот, подписью к картинке — до 950 знаков вместе со ссылкой (подпись редактора добавится после).
Форма:
1. Первая строка — что произошло, с главной цифрой. Организации и аббревиатуры расшифровать при первом упоминании.
2. Пустая строка, затем 2–3 предложения: детали и почему это важно — только то, что есть в статье.
3. Если в статье есть важное неизвестное — одно предложение «Не раскрыто: …».
4. Последняя строка: «Источник: » + один URL первоисточника из списка.
Никаких плейсхолдеров, квадратных скобок, ссылок вида [1], хэштегов, markdown-разметки.`,
  },
  x: {
    id: "x", label: "X", language: "en", maxChars: 280, targetChars: [140, 235],
    image: { width: 1600, height: 900 },
    brief: `Short news post for X in English. Informative, neutral tone, like a wire headline expanded: no jokes, no opinions, no emojis, no questions, no hashtags.
Max 235 characters (a credit line is added after). One or two sentences: what happened, with the key number, and the one detail that matters most (or what is still undisclosed). Spell out organisations on first mention when the acronym alone is unclear ("US regulator FCC").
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

export type DraftSource = { headline: string; dek: string | null; body: string[]; facts: string[]; interpretation: string[]; uncertainties: string[]; citations: { ref: number; publisher: string; title: string; url: string; publishedAt: string | null }[]; editor: string; section: string; editionDate: string; editorBrief?: string };

export type Learning = { edits: { before: string; after: string }[]; published: string[]; rejected?: string[] };

/** Credit line under every post: the N4U[42] editor whose article the post is built on. */
export const signature = (agentId: string) => `prepared by ${agentId.toUpperCase()} · #mindersNews`;
/** Room the signature takes (two newlines + the longest editor name). */
export const SIGNATURE_ROOM = 2 + signature("MERIDIAN").length; // longest editor name

export function buildPrompt(p: ChannelProfile, src: DraftSource, learn: Learning = { edits: [], published: [] }) {
  const system = `You are ${src.editor}, an editor of the N4U[42] newsroom at minders News. You write a ready-to-publish post for ONE channel of Kanat (Kana), an AI and digital-transformation practitioner in Astana who runs the minders AI community.
The post goes out under his account exactly as you write it, with a credit line "prepared by ${src.editor}" added automatically. So: write in his minders voice, build it on your own verified article, and never leave anything for him to fill in.

${p.id === "linkedin" ? `${VOICE_RULES}\n\n${VOICE_EXAMPLES}\n` : "Tone for this channel: informative news, neutral and precise. No humour, no opinions, no emojis, no rhetorical questions.\n"}
Hard rules:
- Use only facts present in the article's "Facts" and "Body". Keep every number, name and date exactly as given.
- Your "Interpretation" is your analysis: you may state a clear position built on it, but forecasts stay conditional ("if…") and get no time horizons the sources don't give. The Unknowns are often the real story — use them.
- The examples use first person because they are Kanat's own stories. Never invent his experiences, team, projects, meetings, experiments or reactions ("we tried", "my team", "мы с командой").
- No placeholders, no notes to the author, no square brackets. Do not write the credit line yourself.
- Banned: generic sentences that would fit any news story; clichés (${BANNED.slice(0, 12).join(", ")} and similar).
- Respect the character limit strictly.

Return ONLY a JSON object:
${p.id === "linkedin" ? `{
  "title_en": "…", "title_ru": "…", "en": "…", "ru": "…",
  "image": { "kicker": "2–4 words, English topic", "stat_value": null, "stat_label": null }
}` : `{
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
  const user = `CHANNEL: ${p.label} · language ${p.language.toUpperCase()} · ${p.id === "linkedin" ? "English part 380–750 characters, Russian part about the same" : `target ${p.targetChars[0]}–${p.targetChars[1]} characters · hard limit ${p.maxChars - SIGNATURE_ROOM} (the credit line is added after)`}

${p.brief}
${src.editorBrief ? `\n# ${src.editor}'S OWN FORMAT FOR THIS KIND OF POST (applies on top of the channel shape)\n${src.editorBrief.trim()}\n` : ""}${edits}${published}${rejected}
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

export type ImageSpec = { kicker: string; headline: string; statValue: string | null; statLabel: string | null; /** Second-language headline (bilingual LinkedIn card). */ headlineAlt?: string | null };

export type LinkedInParts = { title_en: string; title_ru: string; en: string; ru: string };
const CYR = /[А-Яа-яЁё]/;
const sourcesLine = (src: DraftSource) => `Sources: ${[...new Set(src.citations.map((c) => c.publisher.replace(/ — .*$/, "")))].join(" · ")}`;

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
  for (const [k, v, min, max] of [["en", p.en, 250, 900], ["ru", p.ru, 250, 1000]] as const) {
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
