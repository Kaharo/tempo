import { afterEach, describe, expect, it } from "vitest";
import { AGENT_ORDER, applyPatch, listAgentIds, loadAgent, loadFileAgent, orderAgents, setOverridesForTest } from "@/lib/agents/config";
import { mentionsAny, productNames } from "@/lib/agents/run";
import { isTechRelated, postChannels } from "@/lib/aimos/adapt";

afterEach(() => setOverridesForTest(new Map()));

describe("N4U[42] registry", () => {
  it("has seven editors, all loadable, in display order", () => {
    const ids = listAgentIds();
    expect(ids).toHaveLength(7);
    expect(orderAgents(ids)).toEqual(AGENT_ORDER);
    for (const id of ids) {
      const a = loadAgent(id);
      expect(a.config.kicker).not.toBe("");
      expect(a.systemPrompt).not.toContain("{{");
      expect(a.systemPrompt).toContain(a.config.domain);
    }
  });
  it("tech desks publish; the rest publish only technology stories", () => {
    expect(loadAgent("orbix").config.publishing.mode).toBe("always");
    expect(loadAgent("glitch").config.publishing.mode).toBe("always");
    for (const id of ["apex", "gaya", "meridian", "lexicon", "archive"]) expect(loadAgent(id).config.publishing.mode).toBe("tech_only");
  });
  it("site edits change the config and the content hash", () => {
    const base = loadAgent("gaya");
    setOverridesForTest(new Map([["gaya", { patch: { personality: "Пишет как полевой эколог.", publishing: { mode: "never" } }, systemPrompt: null, updatedAt: new Date() }]]));
    const edited = loadAgent("gaya");
    expect(edited.config.personality).toBe("Пишет как полевой эколог.");
    expect(edited.config.publishing.mode).toBe("never");
    expect(edited.config.publishing.channels).toEqual(base.config.publishing.channels);
    expect(edited.systemPrompt).toContain("Пишет как полевой эколог.");
    expect(edited.contentHash).not.toBe(base.contentHash);
    expect(edited.edited).toBe(true);
  });
  it("applyPatch keeps untouched fields from the file", () => {
    const f = loadFileAgent("orbix").config;
    const c = applyPatch(f, { temperature: 0.2 });
    expect(c.model.temperature).toBe(0.2);
    expect(c.model.name).toBe(f.model.name);
    expect(c.keywords).toEqual(f.keywords);
  });
});

describe("publishing rule", () => {
  const tech = { publishing: { mode: "tech_only" as const, channels: ["linkedin", "telegram", "x"] as ("linkedin" | "telegram" | "x")[], brief: "" } };
  it("geopolitics without technology stays for reading", () => {
    expect(postChannels(tech, { topics: ["geopolitics", "world"], text: "Переговоры о перемирии продолжились в Женеве, стороны обменялись пленными." })).toEqual([]);
  });
  it("geopolitics about chips is published", () => {
    expect(postChannels(tech, { topics: ["geopolitics"], text: "США расширили экспортный контроль на чипы и оборудование для дата-центров." })).toEqual(["linkedin", "telegram", "x"]);
  });
  it("does not mistake Russian words containing «ии» for AI", () => {
    expect(isTechRelated({ topics: ["climate"], text: "Комиссии России обсудили инвестиции в энергетику Кении." })).toBe(false);
    expect(isTechRelated({ topics: ["climate"], text: "ИИ и дата-центры увеличили спрос на электроэнергию." })).toBe(true);
  });
  it("respects the channel list", () => {
    expect(postChannels({ publishing: { mode: "always", channels: ["x", "telegram"], brief: "" } }, { topics: [], text: "" })).toEqual(["telegram", "x"]);
  });
});

describe("community attachment", () => {
  it("extracts versioned model names and matches spelling variants", () => {
    const names = productNames("OpenAI releases GPT-5.5 with a 1M context window");
    expect(names).toContain("GPT 5.5");
    expect(mentionsAny("Show HN: I let GPT5.5 run for 3 hours", names)).toBe(true);
    expect(mentionsAny("GPT-4o is still cheaper", names)).toBe(false);
  });
  it("falls back to family names only when no version is present", () => {
    expect(productNames("Anthropic updates Claude for Chrome")).toEqual(["Claude"]);
    expect(productNames("Claude Opus 5.5 is out")).not.toContain("Claude");
  });
});
