import { describe, expect, it } from "vitest";
import { PROFILES, SIGNATURE_ROOM, assembleLinkedIn, buildPrompt, checkLinkedInParts, checkPost, cleanImage, signature, templatePost, type DraftSource } from "@/lib/aimos/channels";

// Real MERIDIAN article from the 30 Nov 2026 edition (abridged).
const src: DraftSource = {
  headline: "FCC разрешила SpaceX разместить на орбите миллион спутников с ИИ-чипами",
  dek: "Одобрение проекта Starmind создаёт первый регуляторный прецедент для космических дата-центров.",
  body: ["25 ноября FCC авторизовала SpaceX развернуть до миллиона спутников. Группировка увеличит число активных спутников примерно в 50 раз."],
  facts: ["FCC авторизовала SpaceX развернуть до 1 млн спутников с ИИ-чипами в рамках проекта Starmind.", "Проект увеличит число спутников на орбите примерно в 50 раз."],
  interpretation: ["Одобрение FCC создаёт регуляторный прецедент для конкурентов."],
  uncertainties: ["Стоимость вывода и охлаждения на орбите не раскрыта."],
  citations: [{ ref: 1, publisher: "The Verge", title: "FCC signs off", url: "https://www.theverge.com/x", publishedAt: "2026-11-25T00:00:00Z" }],
  editor: "MERIDIAN", section: "Экономика", editionDate: "2026-11-30",
};

describe("AIMos channel checks", () => {
  it("enforces per-channel limits", () => {
    const xl = 280 - SIGNATURE_ROOM;
    expect(checkPost(PROFILES.x, "a".repeat(xl + 1), src)).toContain(`text is ${xl + 1} characters; limit is ${xl}`);
    expect(checkPost(PROFILES.x, "a".repeat(xl), src)).toEqual([]);
    expect(checkPost(PROFILES.telegram, `${"б".repeat(990)}\nИсточник: https://www.theverge.com/x`, src).some((e) => e.includes(`limit is ${1000 - SIGNATURE_ROOM}`))).toBe(true);
  });
  it("blocks placeholders, citation markers and foreign URLs", () => {
    expect(checkPost(PROFILES.telegram, "Текст [Ваш комментарий]\nИсточник: https://www.theverge.com/x", src).length).toBeGreaterThan(0);
    expect(checkPost(PROFILES.telegram, "Текст [1]\nИсточник: https://www.theverge.com/x", src).length).toBeGreaterThan(0);
    expect(checkPost(PROFILES.telegram, "Текст\nИсточник: https://evil.example/x", src)).toEqual(["URL not in the article sources: https://evil.example/x"]);
  });
  it("never invents the author's experience or writes the credit line itself", () => {
    const url = "\nИсточник: https://www.theverge.com/x";
    expect(checkPost(PROFILES.telegram, `Мы с командой тоже пробовали.${url}`, src)).toContain("invented personal experience of the author");
    expect(checkPost(PROFILES.linkedin, "We tried this in our project.\n\nSources: The Verge", src)).toContain("invented personal experience of the author");
    expect(checkPost(PROFILES.telegram, `Факт.${url}\nprepared by MERIDIAN`, src)).toContain("do not write the credit line; it is added automatically");
    expect(checkPost(PROFILES.telegram, `Похоже, FCC просто не стала спрашивать.${url}`, src)).toEqual([]);
  });
  it("signs posts with the editor and learns from the owner's edits", () => {
    expect(signature("meridian")).toBe("prepared by MERIDIAN · #mindersNews");
    const { user, system } = buildPrompt(PROFILES.linkedin, src, { edits: [{ before: "Old line.", after: "His line." }], published: ["His published post."] });
    expect(system).toContain("You are MERIDIAN");
    expect(user).toContain("AFTER (his version):\nHis line.");
    expect(user).toContain("His published post.");
    expect(buildPrompt(PROFILES.x, src).user).not.toContain("HOW KANAT CORRECTS");
  });
  it("keeps the minders voice: no lists, only 😁, no hashtags", () => {
    const url = "\nИсточник: https://www.theverge.com/x";
    expect(checkPost(PROFILES.telegram, `Факт.\n— пункт${url}`, src)).toContain("no bullet or numbered lists — write short paragraphs");
    expect(checkPost(PROFILES.telegram, `Факт 😁 и ещё 😁${url}`, src).some((e) => e.startsWith("😁 used 2"))).toBe(true);
    expect(checkPost(PROFILES.telegram, `Факт 🚀${url}`, src)).toContain("only 😁 is allowed, found 🚀");
    expect(checkPost(PROFILES.telegram, `Факт #AI${url}`, src)).toContain("no hashtags");
    expect(checkPost(PROFILES.linkedin, "Fact. 😁\n\nSources: The Verge", src).some((e) => e.startsWith("😁 used 1"))).toBe(true);
  });
  it("Telegram needs the source link, X must not have one", () => {
    expect(checkPost(PROFILES.telegram, "Текст без ссылки", src)).toContain("Telegram post needs the source URL on the last line");
    expect(checkPost(PROFILES.x, "FCC cleared 1M satellites https://www.theverge.com/x", src)).toContain("X post must not contain a URL");
  });
  it("keeps a card figure only if the number is in the article, and never writes a minus", () => {
    const src2 = { ...src, facts: [...src.facts, "Сворачивание в шаблоны сократило объём логов на 98%.", "30% компаний используют открытые модели, 70% — внешние."] };
    const f = cleanImage({ headline: "h", figure: { lead: "Объём логов сократился на", value: "−98%", tail: "после сворачивания в шаблоны", dots: "removed", note: "* По заявлению авторов" } }, src2, PROFILES.linkedin).figure;
    expect(f).toEqual({ lead: "Объём логов сократился на", value: "98%", tail: "после сворачивания в шаблоны", share: 98, dots: "removed", note: "По заявлению авторов", ratio: null });
    const src3 = { ...src, facts: [...src.facts, "В 4 из 8 видов сбоев команда выполняется всегда."] };
    expect(cleanImage({ headline: "h", figure: { lead: "l", value: "4 из 8", tail: "t" } }, src3, PROFILES.linkedin).figure).toMatchObject({ value: "4 из 8", share: null, ratio: { n: 4, m: 8 } });
    expect(cleanImage({ headline: "h", figure: { lead: "l", value: "$40B", tail: "t" } }, src2, PROFILES.linkedin).figure).toBeNull();
    expect(cleanImage({ headline: "h", figure: { lead: "рост", value: "50", tail: "раз" } }, src2, PROFILES.telegram).figure).toMatchObject({ value: "50", share: null, dots: null });
    const c = cleanImage({ headline: "h", compare: { items: [{ value: "30%", label: "открытые модели" }, { value: "70%", label: "внешние" }, { value: "12%", label: "нет в статье" }] } }, src2, PROFILES.linkedin).compare;
    expect(c?.items).toEqual([{ value: "30%", label: "открытые модели", share: 30 }, { value: "70%", label: "внешние", share: 70 }]);
    expect(cleanImage({ headline: "h", compare: { items: [{ value: "30%", label: "одна строка" }] } }, src2, PROFILES.linkedin).compare).toBeNull();
  });
  it("template fallback stays within limits and invents nothing", () => {
    for (const p of Object.values(PROFILES)) {
      const t = templatePost(p, src);
      expect(t.text.length).toBeLessThanOrEqual(p.maxChars - SIGNATURE_ROOM);
      expect(t.text).not.toMatch(/\[/);
    }
    expect(templatePost(PROFILES.telegram, src).text).toMatch(/Источник: https:\/\/www\.theverge\.com\/x$/);
  });
  it("builds the LinkedIn news post of the day (standard of 11 Dec 2026)", () => {
    const text = "Спутниковый интернет работает так: аппарат на орбите принимает сигнал с земли и передаёт его дальше. До сих пор вычисления оставались на земле, в дата-центрах, а спутник был только ретранслятором.\n\nНаземному дата-центру нужны вода для охлаждения, земля, подключение к электросети и годы согласований. Именно в это сейчас упирается рост вычислительных мощностей для ИИ.\n\n25 ноября Федеральная комиссия по связи США (FCC) — регулятор, который выдаёт разрешения на спутники и частоты, — разрешила SpaceX вывести на орбиту до 1 млн спутников с ИИ-чипами в рамках проекта Starmind. Идея в том, чтобы считать прямо на орбите: солнечная энергия там доступна почти постоянно, а разрешение на строительство не требуется.\n\nПо данным регулятора, проект увеличит число спутников на орбите примерно в 50 раз. Для сравнения: это как если бы в городе с одной дорогой построили ещё сорок девять.\n\nSpaceX известна многоразовыми ракетами Falcon и сетью спутникового интернета Starlink.\n\nЧто стоит учитывать: стоимость вывода и охлаждения чипов на орбите не раскрыта, сроки развёртывания компания не называет.";
    const parts = { title: "FCC разрешила SpaceX миллион спутников с ИИ-чипами", text, links: [{ label: "Решение FCC", ref: 1 }, { label: "Нет такого", ref: 9 }] };
    expect(checkLinkedInParts(parts, src)).toEqual([]);
    const post = assembleLinkedIn(parts, src);
    expect(post.startsWith("FCC разрешила SpaceX миллион спутников с ИИ-чипами\n\nСпутниковый")).toBe(true);
    expect(post.endsWith("Подробнее:\nРешение FCC — https://www.theverge.com/x\n\nSources: The Verge")).toBe(true);
    expect(checkPost(PROFILES.linkedin, post, src)).toEqual([]);
    expect(checkLinkedInParts({ ...parts, text: text + " 😁" }, src)).toContain("no emojis in the LinkedIn post");
    expect(checkLinkedInParts({ ...parts, text: "English only ".repeat(120) }, src)).toContain("the post must be in Russian");
    expect(checkLinkedInParts({ ...parts, text: undefined }, src)).toContain('missing "text"');
    expect(checkLinkedInParts({ ...parts, text: text + "\n\nОднако! Есть деталь." }, src).some((e) => e.includes("Однако"))).toBe(true);
    expect(checkLinkedInParts({ ...parts, text: text + "\n\nКто хочет глубже — читайте статью." }, src).some((e) => e.includes("Кто хочет глубже"))).toBe(true);
    expect(checkLinkedInParts({ ...parts, text: text.replace("Что стоит учитывать:", "Ещё:") }, src)).toContain("missing the «Что стоит учитывать:» paragraph");
    expect(checkLinkedInParts({ ...parts, text: text + "\n\nSources: X" }, src)).toContain("do not write the Sources line; it is added automatically");
    expect(checkLinkedInParts({ ...parts, links: [{ label: "x", ref: 9 }] }, src)).toContain('"links" must use ref numbers from the Sources list');
  });
});

import { parsePlan } from "@/lib/aimos/adapt";
describe("channel editor plan", () => {
  const arts = [
    { id: "a1", agentId: "orbix", headline: "Model release", dek: null, body: [], channels: ["linkedin", "telegram", "x"] as ("linkedin" | "telegram" | "x")[] },
    { id: "a2", agentId: "meridian", headline: "Chips export rule", dek: null, body: [], channels: ["linkedin", "x"] as ("linkedin" | "telegram" | "x")[] },
  ];
  it("keeps valid picks with angles, drops unknown ids, ineligible channels and duplicates, applies limits", () => {
    const picks = parsePlan({
      linkedin: [{ id: "a2", angle: "what it changes for buyers", reason: "deepest" }, { id: "a1" }],
      x: [{ id: "a1", angle: "the catch" }, { id: "a1" }, { id: "zzz" }],
      telegram: [{ id: "a2" }, { id: "a1", angle: "you can try it today" }],
    }, arts, ["linkedin", "x", "telegram"]);
    expect(picks).toEqual([
      { articleId: "a2", channel: "linkedin", angle: "what it changes for buyers", reason: "deepest" },
      { articleId: "a1", channel: "x", angle: "the catch", reason: undefined },
      { articleId: "a1", channel: "telegram", angle: "you can try it today", reason: undefined },
    ]);
  });
  it("plans only the requested channels and tolerates garbage", () => {
    expect(parsePlan({ linkedin: [{ id: "a1" }] }, arts, ["x"])).toEqual([]);
    expect(parsePlan("nonsense", arts, ["linkedin"])).toEqual([]);
  });
});

import { parseVerdict, publishable } from "@/lib/aimos/verify";
describe("fact-check guardrail", () => {
  it("fails a post on any error and blocks publishing", () => {
    const fc = parseVerdict({ errors: ["Grafana и ATLAS — разные новости, в посте они слиты в одну"], warnings: [] }, 2);
    expect(fc.status).toBe("failed");
    expect(publishable(fc)).toBe(false);
  });
  it("passes a clean post, keeps warnings for the owner", () => {
    const fc = parseVerdict({ errors: [], warnings: ["150 баллов на Hacker News"] }, 2);
    expect(fc).toEqual({ status: "passed", issues: ["не подтверждено источниками: 150 баллов на Hacker News"], sources: 2 });
    expect(publishable(fc)).toBe(true);
  });
  it("treats an unreadable answer as unchecked and blocks; owner-edited and legacy posts are allowed", () => {
    expect(publishable(parseVerdict("oops", 1))).toBe(false);
    expect(publishable({ status: "unchecked", issues: [], sources: 0 })).toBe(false);
    expect(publishable({ status: "owner", issues: [], sources: 1 })).toBe(true);
    expect(publishable(undefined)).toBe(true);
  });
});
