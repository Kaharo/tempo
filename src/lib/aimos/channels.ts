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
    id: "linkedin", label: "LinkedIn", language: "en", maxChars: 3000, targetChars: [1200, 2200],
    image: { width: 1200, height: 627 },
    brief: `LinkedIn post in English for colleagues and AI practitioners. Analytical, calm, specific.
Structure (short paragraphs, blank line between them, no headings, no emojis):
1. What happened — who, what, when, with the key number. 1–2 sentences.
2. Why it matters / the logic behind it — 1 paragraph, only what the sources support.
3. "What this could change:" followed by 2–3 lines starting with "— ". Each is a consequence for a named group (companies, regulators, buyers of AI infrastructure, competitors). Phrase forecasts conditionally ("if…, then…"); never as established fact; no time horizons the sources don't give.
4. "What we don't know yet:" followed by 2–3 lines starting with "— ", taken from the uncertainties.
5. AUTHOR'S TAKE only if provided (see below), in first person.
6. Last line: "Sources: " + publisher names separated by " · ". No URLs in the post body.
Hashtags: 0–3 at the very end, only if they are specific (e.g. #SpaceX), never generic (#AI #Innovation).`,
  },
  telegram: {
    id: "telegram", label: "Telegram", language: "ru", maxChars: 1000, targetChars: [650, 950],
    image: { width: 1280, height: 1280 },
    brief: `Пост для Telegram-канала сообщества практиков (minders), на русском, разговорный, но точный.
Текст пойдёт подписью к картинке, поэтому строго до 1000 знаков, включая ссылку. Публикуется без правок: никаких плейсхолдеров, пометок, квадратных скобок, ссылок вида [1].
Структура:
1. Суть в 1–2 строках: кто, что, ключевая цифра.
2. Пустая строка, затем 2–3 строки, начинающиеся с «— »: что это может изменить и для кого (условно, без выдуманных сроков).
3. Одна строка «Чего не знаем: …» — самое важное неизвестное.
4. МНЕНИЕ АВТОРА — только если оно дано (см. ниже), от первого лица, одной-двумя фразами.
5. Последняя строка: «Источник: » + один URL первоисточника из списка.
Без хэштегов, без эмодзи, без markdown-разметки (звёздочек, подчёркиваний).`,
  },
  x: {
    id: "x", label: "X", language: "en", maxChars: 280, targetChars: [160, 270],
    image: { width: 1600, height: 900 },
    brief: `Post for X (account "The Curious Builder", rubric AI Radar), English, max 270 characters.
One idea: the fact with its key number + the single least obvious consequence or open question. Plain words, no thread, no URL (the link goes in a reply), 0–1 hashtag, no emojis.`,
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

export function buildPrompt(p: ChannelProfile, src: DraftSource, authorNote: string) {
  const system = `You are the AIMos channel editor for Kanat (Kana), an AI and digital-transformation practitioner in Astana.
You adapt one verified analytical article into a native post for ONE channel. You do not add facts.

Hard rules:
- Use only facts present in the article's "Facts" and "Body". Keep every number, name and date exactly as given.
- The editor's "Interpretation" is analysis, not Kanat's opinion. Use it for consequences, phrased as conditional analysis, never as "I think".
- First person ("I", "я") is allowed ONLY inside the author's take, and only if AUTHOR NOTE is non-empty. Translate/condense it faithfully; do not add opinions he did not give.
- If AUTHOR NOTE is empty: no first person, no opinion section, no placeholder.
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
  const user = `CHANNEL: ${p.label} · language ${p.language.toUpperCase()} · target ${p.targetChars[0]}–${p.targetChars[1]} characters · hard limit ${p.maxChars}

${p.brief}

AUTHOR NOTE (Kanat's own words; may be empty):
${authorNote.trim() || "(empty)"}

# ARTICLE (by ${src.editor}, section ${src.section}, edition ${src.editionDate}; original language Russian)
Headline: ${src.headline}
Dek: ${src.dek ?? ""}

Body:
${src.body.join("\n\n")}

Facts:
${src.facts.map((f) => `- ${f}`).join("\n")}

Interpretation (editor's analysis):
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
export function checkPost(p: ChannelProfile, text: string, src: DraftSource, authorNote: string): string[] {
  const errors: string[] = [];
  const t = text.trim();
  if (!t) errors.push("empty text");
  if (t.length > p.maxChars) errors.push(`text is ${t.length} characters; limit is ${p.maxChars}`);
  if (/\[(\d+|ваш|your|комментар|author|todo)/i.test(t)) errors.push("contains a placeholder or citation marker in square brackets");
  const low = t.toLowerCase();
  for (const b of BANNED) if (low.includes(b)) errors.push(`banned phrase: "${b}"`);
  if (!authorNote.trim()) {
    const fp = p.language === "ru" ? /(^|[\s«(])(я|мне|меня|по-моему|на мой взгляд)(?=[\s,.!?:;»)]|$)/i : /(^|[\s"(])(I|I'm|I've|I'd|in my view|my take)(?=[\s,.!?:;")'’]|$)/;
    if (fp.test(t)) errors.push("first-person opinion without an author note");
  }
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
export function templatePost(p: ChannelProfile, src: DraftSource, authorNote: string): { text: string; image: ImageSpec } {
  const first = src.citations[0];
  const note = authorNote.trim();
  const lines: string[] = [];
  if (p.id === "x") {
    const s = `${src.headline}. ${src.uncertainties[0] ?? ""}`.trim();
    lines.push(s.length > 270 ? s.slice(0, 267).replace(/\s+\S*$/, "") + "…" : s);
  } else if (p.id === "telegram") {
    lines.push(src.dek ? `${src.headline}. ${src.dek}` : src.headline, "");
    src.interpretation.slice(0, 2).forEach((x) => lines.push(`— ${x}`));
    if (src.uncertainties[0]) lines.push("", `Чего не знаем: ${src.uncertainties[0]}`);
    if (note) lines.push("", note);
    if (first) lines.push("", `Источник: ${first.url}`);
  } else {
    lines.push(src.headline, "", ...(src.dek ? [src.dek, ""] : []));
    lines.push("Что это может изменить:", ...src.interpretation.slice(0, 3).map((x) => `— ${x}`), "");
    lines.push("Чего мы пока не знаем:", ...src.uncertainties.slice(0, 3).map((x) => `— ${x}`));
    if (note) lines.push("", note);
    lines.push("", `Источники: ${[...new Set(src.citations.map((c) => c.publisher))].join(" · ")}`);
  }
  let text = lines.join("\n").trim();
  if (text.length > p.maxChars) text = text.slice(0, p.maxChars - 1).replace(/\s+\S*$/, "") + "…";
  return { text, image: { kicker: src.section, headline: src.headline, statValue: null, statLabel: null } };
}

export function shareUrl(channel: Channel, text: string, url?: string) {
  const t = encodeURIComponent(text);
  if (channel === "telegram") return `https://t.me/share/url?url=${encodeURIComponent(url ?? "")}&text=${t}`;
  if (channel === "linkedin") return `https://www.linkedin.com/feed/?shareActive=true&text=${t}`;
  return `https://x.com/intent/post?text=${t}`;
}
