import { afterEach, describe, expect, it, vi } from "vitest";
import { oauthHeader } from "@/lib/publish/x";
import { postToTelegram, telegramConfigured } from "@/lib/publish/telegram";

describe("X OAuth 1.0a header", () => {
  it("is deterministic for a fixed nonce and timestamp and carries all oauth fields", () => {
    const keys = { key: "ck", secret: "cs", token: "at", tokenSecret: "as" };
    const a = oauthHeader("POST", "https://api.x.com/2/tweets", keys, "nonce1", "1700000000");
    const b = oauthHeader("POST", "https://api.x.com/2/tweets", keys, "nonce1", "1700000000");
    expect(a).toBe(b);
    for (const f of ["oauth_consumer_key=\"ck\"", "oauth_token=\"at\"", "oauth_nonce=\"nonce1\"", "oauth_signature_method=\"HMAC-SHA1\"", "oauth_timestamp=\"1700000000\"", "oauth_version=\"1.0\"", "oauth_signature="]) expect(a).toContain(f);
    expect(oauthHeader("POST", "https://api.x.com/2/tweets", { ...keys, secret: "other" }, "nonce1", "1700000000")).not.toBe(a);
  });
});

describe("Telegram bot publishing", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  it("reports missing settings", () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", ""); vi.stubEnv("TELEGRAM_CHAT_ID", ""); vi.stubEnv("TELEGRAM_CHANNEL_ID", "");
    expect(telegramConfigured()).toEqual({ ok: false, missing: ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"] });
  });
  it("sends the card with the post as caption to the chat and topic", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:abc"); vi.stubEnv("TELEGRAM_CHAT_ID", "@minders_ai"); vi.stubEnv("TELEGRAM_THREAD_ID", "7");
    const calls: { url: string; body: FormData }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: { body: FormData }) => {
      calls.push({ url, body: init.body });
      return new Response(JSON.stringify({ ok: true, result: { message_id: 42, chat: { username: "minders_ai" } } }));
    }));
    const out = await postToTelegram("Новость.\n\nИсточник: https://example.com", new Uint8Array([1, 2, 3]));
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.telegram.org/bot123:abc/sendPhoto");
    expect(calls[0].body.get("chat_id")).toBe("@minders_ai");
    expect(calls[0].body.get("message_thread_id")).toBe("7");
    expect(calls[0].body.get("caption")).toContain("Новость.");
    expect(out).toEqual({ id: "42", url: "https://t.me/minders_ai/42" });
  });
  it("surfaces Telegram errors", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:abc"); vi.stubEnv("TELEGRAM_CHAT_ID", "-100123");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: false, description: "Forbidden: bot is not a member of the channel chat" }))));
    await expect(postToTelegram("x")).rejects.toThrow("bot is not a member");
  });
});
