/**
 * Telegram publishing through the owner's bot (Bot API sendPhoto / sendMessage).
 * The bot must be an admin of the channel, or a member allowed to post in the community chat.
 * TELEGRAM_CHAT_ID: @channelname or numeric id (-100…); TELEGRAM_THREAD_ID: optional topic in a forum chat.
 */
export const TELEGRAM_ENV = ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"] as const;

const chatId = () => process.env.TELEGRAM_CHAT_ID || process.env.TELEGRAM_CHANNEL_ID || "";

export function telegramConfigured() {
  const missing: string[] = [];
  if (!process.env.TELEGRAM_BOT_TOKEN) missing.push("TELEGRAM_BOT_TOKEN");
  if (!chatId()) missing.push("TELEGRAM_CHAT_ID");
  return { ok: missing.length === 0, missing };
}

type TgResult = { ok: boolean; result?: { message_id: number; chat?: { username?: string } }; description?: string };

/** Sends the card with the post as caption (≤ 1024 chars); longer text goes as photo + separate message. */
export async function postToTelegram(text: string, image?: Uint8Array<ArrayBuffer>): Promise<{ id: string; url: string | null }> {
  const api = `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}`;
  const thread = process.env.TELEGRAM_THREAD_ID;
  const base: Record<string, string> = { chat_id: chatId(), ...(thread ? { message_thread_id: thread } : {}) };
  const call = async (method: string, body: FormData | Record<string, unknown>) => {
    const res = await fetch(`${api}/${method}`, body instanceof FormData ? { method: "POST", body } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = (await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }))) as TgResult;
    if (!j.ok || !j.result) throw new Error(`Telegram ${method}: ${j.description ?? `HTTP ${res.status}`}`);
    return j.result;
  };
  let msg: TgResult["result"];
  if (image) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(base)) fd.append(k, v);
    fd.append("photo", new Blob([new Uint8Array(image)], { type: "image/png" }), "post.png");
    if (text.length <= 1024) fd.append("caption", text);
    msg = await call("sendPhoto", fd);
    if (text.length > 1024) msg = await call("sendMessage", { ...base, text, link_preview_options: { is_disabled: true } });
  } else {
    msg = await call("sendMessage", { ...base, text, link_preview_options: { is_disabled: true } });
  }
  const user = msg!.chat?.username ?? (chatId().startsWith("@") ? chatId().slice(1) : null);
  return { id: String(msg!.message_id), url: user ? `https://t.me/${user}/${msg!.message_id}` : null };
}
