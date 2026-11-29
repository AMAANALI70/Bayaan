import "server-only";
import { STATUS_LABEL, type CaseRecord } from "./types";

const TOKEN = () => process.env.TELEGRAM_BOT_TOKEN;

/** Sends one message. Network failures (timeouts on the way to Telegram) are retried 3 times. */
export async function tgSend(chatId: number, text: string): Promise<boolean> {
  const token = TOKEN();
  if (!token) return false;
  const delays = [0, 1_000, 3_000];
  for (const [i, wait] of delays.entries()) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return true;
      // Telegram answered with a refusal (blocked bot, bad chat id): retrying will not help
      console.error(`[telegram] send refused (${res.status}): ${(await res.text()).slice(0, 200)}`);
      return false;
    } catch (e) {
      const err = e as Error & { cause?: { code?: string; message?: string } };
      console.error(`[telegram] send attempt ${i + 1}/${delays.length} failed: ${err.cause?.code || err.cause?.message || err.message}`);
    }
  }
  return false;
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function statusMessage(c: CaseRecord): string {
  const last = c.history[c.history.length - 1];
  const label = STATUS_LABEL[c.status];
  const local = c.lang === "en" ? "" : `\n${label[c.lang]}`;
  const lines = [
    `🗂 <b>Bayaan · ${c.id}</b>`,
    `Status: <b>${label.en}</b>${local}`,
  ];
  if (c.portal?.ackNo) lines.push(`e-FIR Ack No: <code>${c.portal.ackNo}</code>`);
  if (c.portal?.firNo) lines.push(`FIR No: <code>${c.portal.firNo}</code> · ${esc(c.portal.station)}`);
  if (c.portal?.io) lines.push(`Investigating Officer: ${esc(c.portal.io)}`);
  if (last?.note) lines.push(`Note: ${esc(last.note)}`);
  const base = process.env.NEXT_PUBLIC_APP_URL;
  if (base) lines.push(`\nTrack: ${base}/track?id=${c.id}`);
  return lines.join("\n");
}

export async function notifyCase(c: CaseRecord) {
  await Promise.all(c.telegramChats.map((id) => tgSend(id, statusMessage(c))));
}

export function botUsername() {
  return process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "";
}
