import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { decryptChannelCredentials } from "@/lib/channel-credentials";
import { saveIncomingChannelMessage } from "@/lib/channel-inbound";

export const runtime = "nodejs";
type Params = { params: { channelId: string } };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export async function POST(request: Request, { params }: Params) {
  const channel = await prisma.channelConnection.findUnique({ where: { id: params.channelId } });
  if (!channel || channel.platform !== "telegram_bot" || !channel.enabled || channel.status !== "connected" || !channel.credentialsEncrypted) {
    return NextResponse.json({ error: "Webhook Telegram không được cấu hình." }, { status: 404 });
  }

  try {
    const credentials = decryptChannelCredentials(channel.credentialsEncrypted);
    const expectedToken = typeof credentials.webhookSecret === "string" ? credentials.webhookSecret : "";
    const receivedToken = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
    const expected = Buffer.from(expectedToken);
    const received = Buffer.from(receivedToken);
    if (!expected.length || expected.length !== received.length || !timingSafeEqual(expected, received)) {
      return NextResponse.json({ error: "Chữ ký webhook không hợp lệ." }, { status: 403 });
    }

    const payload: unknown = await request.json();
    if (!isRecord(payload) || !isRecord(payload.message)) return NextResponse.json({ ok: true });
    const message = payload.message;
    const chat = isRecord(message.chat) ? message.chat : null;
    const sender = isRecord(message.from) ? message.from : null;
    if (!chat || !sender || (typeof chat.id !== "number" && typeof chat.id !== "string")
      || (typeof message.message_id !== "number" && typeof message.message_id !== "string")) {
      return NextResponse.json({ error: "Cấu trúc tin nhắn Telegram không hợp lệ." }, { status: 400 });
    }
    if (typeof message.text !== "string" || !message.text.trim()) return NextResponse.json({ ok: true });

    const name = [sender.first_name, sender.last_name].filter((part): part is string => typeof part === "string" && Boolean(part.trim())).join(" ")
      || (typeof sender.username === "string" ? `@${sender.username}` : `Telegram ${String(sender.id ?? chat.id)}`);
    await saveIncomingChannelMessage({
      channelId: channel.id,
      channel: "TELEGRAM",
      externalUserId: String(chat.id),
      externalMessageId: String(message.message_id),
      name,
      text: message.text.trim().slice(0, 4000),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Processing Telegram channel webhook failed:", error);
    return NextResponse.json({ error: "Không thể xử lý tin nhắn Telegram." }, { status: 500 });
  }
}
