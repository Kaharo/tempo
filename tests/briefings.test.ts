import { describe, expect, it } from "vitest";
import { briefingSources, ingestBriefingItem } from "@/lib/briefings";

describe("briefing sources", () => {
  it("accepts AI news and the morning brief only", () => {
    expect(briefingSources().map((s) => s.id)).toEqual(["aimos-digest", "morning-brief"]);
  });
  it("rejects investment summaries before touching the database", async () => {
    expect(await ingestBriefingItem({ source: "investment", headline: "S&P 500" })).toMatchObject({ ok: false, status: 400 });
  });
});
