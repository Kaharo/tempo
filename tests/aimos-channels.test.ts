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
  it("keeps an image stat only if the number is in the article", () => {
    expect(cleanImage({ headline: "h", stat_value: "×50", stat_label: "рост" }, src, PROFILES.telegram).statValue).toBe("×50");
    expect(cleanImage({ headline: "h", stat_value: "$40B", stat_label: "cost" }, src, PROFILES.linkedin).statValue).toBeNull();
  });
  it("template fallback stays within limits and invents nothing", () => {
    for (const p of Object.values(PROFILES)) {
      const t = templatePost(p, src);
      expect(t.text.length).toBeLessThanOrEqual(p.maxChars - SIGNATURE_ROOM);
      expect(t.text).not.toMatch(/\[/);
    }
    expect(templatePost(PROFILES.telegram, src).text).toMatch(/Источник: https:\/\/www\.theverge\.com\/x$/);
  });
  it("builds the bilingual LinkedIn news post of the day (A-005 format)", () => {
    const en = "The US Federal Communications Commission (FCC), the regulator that licenses satellites and spectrum, approved SpaceX putting up to 1 million satellites with AI chips into orbit.\n\nIt is the first licence for data centres in space.\n\nThe pitch makes sense: on the ground a data centre needs water, land, a grid connection and years of approvals.\n\nWhat it changes:\n→ Buyers of AI compute get a new option to compare against, if the price is right.\n→ Competitors such as Google and Blue Origin now have a regulatory template for their own filings.\n\nHowever! Nobody has disclosed what it costs.\n\nEveryone forgot about the price.";
    const ru = "Федеральная комиссия по связи США (FCC) — регулятор, который выдаёт разрешения на спутники и частоты, — разрешила SpaceX вывести до 1 млн спутников с ИИ-чипами.\n\nЭто первое разрешение на дата-центры в космосе.\n\nИдея понятная: на земле дата-центру нужны вода, земля, подключение к сети и годы согласований.\n\nЧто это меняет:\n→ У покупателей вычислительных мощностей появляется новая альтернатива, если цена сойдётся.\n→ У конкурентов вроде Google и Blue Origin теперь есть регуляторный шаблон для собственных заявок.\n\nОднако! Никто не раскрыл, сколько это стоит.\n\nВсе забыли про цену и космический мусор на орбите.";
    const parts = { title_en: "A million AI satellites approved. What's the cost?", title_ru: "Миллион ИИ-спутников одобрен. Какова цена?", en, ru };
    expect(checkLinkedInParts(parts)).toEqual([]);
    const post = assembleLinkedIn(parts, src);
    expect(post.startsWith("A million AI satellites approved. What's the cost?\n\n")).toBe(true);
    expect(post).toContain("\n\n—\n\nФедеральная комиссия");
    expect(post.endsWith("Sources: The Verge")).toBe(true);
    expect(checkPost(PROFILES.linkedin, post, src)).toEqual([]);
    expect(checkLinkedInParts({ ...parts, en: en + " 😁" })).toContain("no emojis in the LinkedIn post");
    expect(checkLinkedInParts({ ...parts, ru: en })).toContain("Russian part is not in Russian");
    expect(checkLinkedInParts({ ...parts, en: ru })).toContain("English part contains Russian text");
    expect(checkLinkedInParts({ ...parts, ru: undefined })).toContain('missing "ru"');
    expect(checkLinkedInParts({ ...parts, en: en + "\n\nSources: X" })).toContain("do not write the Sources line; it is added automatically");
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

import { cleanExample } from "@/lib/aimos/channels";
describe("card example (infographic)", () => {
  it("keeps a short before → after example and drops incomplete ones", () => {
    expect(cleanExample({ before_label: "Raw logs", before: ["User 4821 failed login", "User 1093 failed login"], after_label: "One template", after: "User <ID> failed login", note: "× 1,000" }))
      .toEqual({ beforeLabel: "Raw logs", before: ["User 4821 failed login", "User 1093 failed login"], afterLabel: "One template", after: "User <ID> failed login", note: "× 1,000" });
    expect(cleanExample({ before: ["only one"], after: "x" })).toBeNull();
    expect(cleanExample(null)).toBeNull();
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
