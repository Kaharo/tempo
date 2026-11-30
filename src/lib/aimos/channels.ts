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
    id: "linkedin", label: "LinkedIn", language: "en", maxChars: 3000, targetChars: [1000, 1900],
    // Image post, not a link preview: 4:5 portrait takes the most room in the mobile feed.
    image: { width: 1080, height: 1350 },
    brief: `LinkedIn post in English, in the minders voice adapted to English (keep the rhythm and humour, not the Russian idioms). This is the channel for your analysis: readers are colleagues and AI practitioners who want to know what it means.
Shape (paragraphs of 1–3 short sentences, blank line between them):
1. The surprising fact itself, with the key number. Optionally a short dry second line ("And no, that's not a typo. 😁").
2. Two or three facts that make it concrete — who, how much, what's new. Organisations' claims as their claims ("SpaceX says…").
3. The logic behind it in plain words — why someone is doing this at all.
4. The turn in one short line ("Sounds like a plan. But a few details are missing."), then what isn't known, told through the concrete contrast in the facts.
5. Your analysis: what it could change and for whom (companies, regulators, buyers of AI infrastructure, competitors) — conditional, specific, no time horizons the sources don't give.
6. A closing line that returns to the opening image or makes a two-half parallel. Not a moral, not a summary.
7. Last line: "Sources: " + publisher names separated by " · ". No URLs in the body. No hashtags.`,
  },
  telegram: {
    id: "telegram", label: "Telegram", language: "ru", maxChars: 1000, targetChars: [400, 850],
    image: { width: 1280, height: 1280 },
    brief: `Пост для Telegram-канала minders на русском. Его публикуют без правок, подписью к картинке, поэтому строго до 950 знаков вместе со ссылкой (подпись редактора добавится после).
Форма (короткие абзацы по одной-две фразы, пустая строка между ними):
1. Сам неожиданный факт с цифрой.
2. Одна-две детали, которые делают его осязаемым.
3. Поворот одной короткой фразой и то, чего не хватает или что не сходится, — через конкретный контраст из фактов. Юмор — только если он вырастает из этого контраста.
4. Можно закончить коротким вопросом к сообществу, если он настоящий и конкретный (что бы вы сделали / кто уже пробовал), а не приманка.
5. Последняя строка: «Источник: » + один URL первоисточника из списка.
Никаких плейсхолдеров, квадратных скобок, ссылок вида [1], хэштегов, markdown-звёздочек.`,
  },
  x: {
    id: "x", label: "X", language: "en", maxChars: 280, targetChars: [140, 235],
    image: { width: 1600, height: 900 },
    brief: `Post for X (account "The Curious Builder", rubric AI Radar) in English, minders voice, max 235 characters (a 40-character credit line is added after).
The fact with its number + the one detail that doesn't add up, as a dry two-half line. Like A-002: short lines, punchline from the facts, 😁 at most once. No URL (the link goes in a reply), no hashtags.`,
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

export type DraftSource = { headline: string; dek: string | null; body: string[]; facts: string[]; interpretation: string[]; uncertainties: string[]; citations: { ref: number; publisher: string; title: string; url: string; publishedAt: string | null }[]; editor: string; section: string; editionDate: string };

export type Learning = { edits: { before: string; after: string }[]; published: string[] };

/** Credit line under every post: the N4U[42] editor whose article the post is built on. */
export const signature = (agentId: string) => `prepared by ${agentId.toUpperCase()} · #mindersNews`;
/** Room the signature takes (two newlines + the longest editor name). */
export const SIGNATURE_ROOM = 2 + signature("LEXICON").length;

export function buildPrompt(p: ChannelProfile, src: DraftSource, learn: Learning = { edits: [], published: [] }) {
  const system = `You are ${src.editor}, an editor of the N4U[42] newsroom at minders News. You write a ready-to-publish post for ONE channel of Kanat (Kana), an AI and digital-transformation practitioner in Astana who runs the minders AI community.
The post goes out under his account exactly as you write it, with a credit line "prepared by ${src.editor}" added automatically. So: write in his minders voice, build it on your own verified article, and never leave anything for him to fill in.

${VOICE_RULES}

${VOICE_EXAMPLES}

Hard rules:
- Use only facts present in the article's "Facts" and "Body". Keep every number, name and date exactly as given.
- Your "Interpretation" is your analysis: you may state a clear position built on it, but forecasts stay conditional ("if…") and get no time horizons the sources don't give. The Unknowns are often the real story — use them.
- The examples use first person because they are Kanat's own stories. Never invent his experiences, team, projects, meetings, experiments or reactions ("we tried", "my team", "мы с командой").
- No placeholders, no notes to the author, no square brackets. Do not write the credit line yourself.
- Banned: generic sentences that would fit any news story; clichés (${BANNED.slice(0, 12).join(", ")} and similar).
- Respect the character limit strictly.

Return ONLY a JSON object:
{
  "text": "the post, ready to publish",
  "image": {
    "kicker": "2–4 words: topic, in the post language",
    "headline": "≤ 12 words, the fact, in the post language",
    "stat_value": "one number copied exactly from the facts, or null",
    "stat_label": "≤ 7 words explaining the number, or null"
  }
}`;
  const cits = src.citations.map((c) => `[${c.ref}] ${c.publisher} — ${c.title} — ${c.url}${c.publishedAt ? ` (${c.publishedAt.slice(0, 10)})` : ""}`).join("\n");
  const edits = learn.edits.length ? `
# HOW KANAT CORRECTS POSTS (most recent first) — learn his preferences from the difference and apply them
${learn.edits.map((e, i) => `## Edit ${i + 1}\nBEFORE:\n${e.before}\nAFTER (his version):\n${e.after}`).join("\n\n")}
` : "";
  const published = learn.published.length ? `
# POSTS HE PUBLISHED ON THIS CHANNEL (his final versions — the closest reference for tone and length)
${learn.published.map((t, i) => `## ${i + 1}\n${t}`).join("\n\n")}
` : "";
  const user = `CHANNEL: ${p.label} · language ${p.language.toUpperCase()} · target ${p.targetChars[0]}–${p.targetChars[1]} characters · hard limit ${p.maxChars - SIGNATURE_ROOM} (the credit line is added after)

${p.brief}
${edits}${published}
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

export type ImageSpec = { kicker: string; headline: string; statValue: string | null; statLabel: string | null };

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
  if (/^\s*(?:[-–—•*]|\d+[.)])\s/m.test(t)) errors.push("no bullet or numbered lists — write short paragraphs");
  const grin = (t.match(/😁/g) ?? []).length;
  if (grin > (p.id === "linkedin" ? 3 : 1)) errors.push(`😁 used ${grin} times; limit for ${p.label} is ${p.id === "linkedin" ? 3 : 1}`);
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
    lines.push("", `Источники: ${[...new Set(src.citations.map((c) => c.publisher))].join(" · ")}`);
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
