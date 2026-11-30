import { describe, expect, it } from "vitest";
import { PROFILES, SIGNATURE_ROOM, buildPrompt, checkPost, cleanImage, signature, templatePost, type DraftSource } from "@/lib/aimos/channels";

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
    expect(checkPost(PROFILES.linkedin, "Fact. 😁\n\nTwist. 😁\n\nEnd. 😁\n\nSources: The Verge", src)).toEqual([]);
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
});
