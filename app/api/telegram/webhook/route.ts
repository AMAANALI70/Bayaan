import { NextResponse } from "next/server";
import { subscribeTelegram } from "@/lib/caseflow";
import { getCase } from "@/lib/store";
import { statusMessage, tgSend } from "@/lib/telegram";
import { telegramSecret } from "@/lib/telegramSecret";
import { safeEqual } from "@/lib/security";

export const runtime = "nodejs";

const ID_RE = /BAY-[A-Z0-9]{6}/i;

const HELP = `🙏 <b>Bayaan</b> — complaint status updates

• Open the link from the Bayaan app, or
• Send your complaint ID, e.g. <code>BAY-7K3P9Q</code>

I'll send you a message every time the police update your complaint.
/status BAY-XXXXXX — check status now`;

/** Telegram webhook (prod) — local dev uses scripts/telegram-poll.mjs which forwards here. */
export async function POST(req: Request) {
  const secret = await telegramSecret();
  if (secret && !safeEqual(req.headers.get("x-telegram-bot-api-secret-token") ?? "", secret)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const update = await req.json().catch(() => null);
  const msg = update?.message;
  if (!msg?.chat?.id) return NextResponse.json({ ok: true });
  const chatId: number = msg.chat.id;
  const text: string = (msg.text || "").trim();

  const match = text.match(ID_RE);
  if (!match) {
    await tgSend(chatId, HELP);
    return NextResponse.json({ ok: true });
  }
  const id = match[0].toUpperCase();
  const isStatusOnly = text.startsWith("/status");
  const c = isStatusOnly ? await getCase(id) : await subscribeTelegram(id, chatId);
  if (!c) {
    await tgSend(chatId, `❌ No complaint found with ID <code>${id}</code>. Please check and send again.`);
  } else {
    if (!isStatusOnly) await tgSend(chatId, `✅ Subscribed! You'll get live updates for <b>${id}</b>.`);
    await tgSend(chatId, statusMessage(c));
  }
  return NextResponse.json({ ok: true });
}
