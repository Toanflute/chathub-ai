import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { decryptChannelCredentials } from "@/lib/channel-credentials";
import { saveIncomingChannelMessage } from "@/lib/channel-inbound";
import { getSystemSecret } from "@/lib/system-settings";

type MetaPlatform = "facebook" | "instagram";

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export async function verifyMetaWebhook(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const providedToken = url.searchParams.get("hub.verify_token") ?? "";
  const challenge = url.searchParams.get("hub.challenge");
  if (mode !== "subscribe" || !challenge) {
    return NextResponse.json({ error: "Yêu cầu xác minh webhook không hợp lệ." }, { status: 400 });
  }
  try {
    const expectedToken = await getSystemSecret("channels", "facebookVerifyToken");
    if (!expectedToken) return NextResponse.json({ error: "Verify Token chưa được cấu hình." }, { status: 503 });
    const expected = Buffer.from(expectedToken);
    const received = Buffer.from(providedToken);
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
      return NextResponse.json({ error: "Verify Token không hợp lệ." }, { status: 403 });
    }
    return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  } catch {
    return NextResponse.json({ error: "Không thể xác minh webhook. Kiểm tra cấu hình mã hoá khoá bí mật." }, { status: 503 });
  }
}

export async function receiveMetaWebhook(request: Request, platform: MetaPlatform) {
  let appSecret: string;
  try {
    appSecret = process.env.META_APP_SECRET || await getSystemSecret("channels", "facebookAppSecret") || "";
  } catch (error) {
    console.error("Loading Meta webhook secret failed:", error);
    return NextResponse.json({ error: "Không thể tải cấu hình webhook." }, { status: 503 });
  }
  if (!appSecret) return NextResponse.json({ error: "Webhook Meta chưa được cấu hình." }, { status: 503 });

  const rawBody = await request.text();
  const providedSignature = request.headers.get("x-hub-signature-256") ?? "";
  const expectedSignature = `sha256=${createHmac("sha256", appSecret).update(rawBody).digest("hex")}`;
  const expected = Buffer.from(expectedSignature);
  const received = Buffer.from(providedSignature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return NextResponse.json({ error: "Chữ ký webhook Meta không hợp lệ." }, { status: 403 });
  }

  try {
    const body: unknown = JSON.parse(rawBody);
    if (!isRecord(body) || !Array.isArray(body.entry)) return NextResponse.json({ error: "Nội dung webhook không hợp lệ." }, { status: 400 });
    const entries = body.entry.filter(isRecord);
    const channels = await prisma.channelConnection.findMany({
      where: { platform, enabled: true, status: "connected" },
    });

    for (const entry of entries) {
      if (typeof entry.id !== "string" || !Array.isArray(entry.messaging)) continue;
      const events = entry.messaging.filter(isRecord);
      for (const event of events) {
        const sender = isRecord(event.sender) ? event.sender : null;
        const recipient = isRecord(event.recipient) ? event.recipient : null;
        const message = isRecord(event.message) ? event.message : null;
        if (!sender || !recipient || !message || message.is_echo === true
          || typeof sender.id !== "string" || typeof recipient.id !== "string"
          || typeof message.mid !== "string" || typeof message.text !== "string" || !message.text.trim()) continue;

        let channel = channels.find((item) => item.externalAccountId === entry.id || item.externalAccountId === recipient.id);
        if (!channel && platform === "instagram") {
          for (const item of channels) {
            if (!item.credentialsEncrypted) continue;
            const credentials = decryptChannelCredentials(item.credentialsEncrypted);
            if (credentials.pageId === entry.id || credentials.pageId === recipient.id) {
              channel = item;
              break;
            }
          }
        }
        if (!channel) continue;

        await saveIncomingChannelMessage({
          channelId: channel.id,
          channel: platform === "facebook" ? "MESSENGER" : "INSTAGRAM",
          externalUserId: sender.id,
          externalMessageId: message.mid,
          name: `${platform === "facebook" ? "Messenger" : "Instagram"} ${sender.id.slice(-6)}`,
          text: message.text.trim().slice(0, 4000),
        });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Processing Meta webhook failed:", error);
    return NextResponse.json({ error: "Không thể xử lý tin nhắn Meta." }, { status: 500 });
  }
}
