import { describe, expect, it } from "vitest";
import { checkManualPost, readManualPosts } from "@/lib/aimos/manual";

describe("manual posts", () => {
  it("every committed post is valid", () => {
    for (const p of readManualPosts()) expect(checkManualPost(p), p.title).toEqual([]);
  });
  it("rejects a post without sources or with an unsafe image path", () => {
    const p = readManualPosts()[0];
    expect(checkManualPost({ ...p, sources: [] })).toContain("no sources");
    expect(checkManualPost({ ...p, image: "../../.env" })).toContain("image not found");
  });
});
