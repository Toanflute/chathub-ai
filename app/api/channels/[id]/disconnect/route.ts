import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAuthenticatedRequest } from "@/lib/api-auth";
import { isPrismaNotFoundError } from "@/lib/prisma-errors";
import { decryptChannelCredentials } from "@/lib/channel-credentials";

export const runtime = "nodejs";
type Params = { params: { id: string } };

export async function POST(_request: Request, { params }: Params) {
  if (!isAuthenticatedRequest()) return NextResponse.json({ error: "Cần đăng nhập để ngắt kết nối kênh." }, { status: 401 });
  try {
    const current = await prisma.channelConnection.findUnique({ where: { id: params.id } });
    if (!current) return NextResponse.json({ error: "Không tìm thấy tài khoản kênh." }, { status: 404 });
    if (current.platform === "telegram_bot" && current.credentialsEncrypted) {
      try {
        const credentials = decryptChannelCredentials(current.credentialsEncrypted);
        if (typeof credentials.accessToken === "string") {
          await fetch(`https://api.telegram.org/bot${credentials.accessToken}/deleteWebhook`, {
            method: "POST",
            signal: AbortSignal.timeout(10_000),
            cache: "no-store",
          });
        }
      } catch (error) {
        console.error("Removing Telegram webhook failed while disconnecting:", error);
      }
    }
    const channel = await prisma.channelConnection.update({
      where: { id: params.id },
      data: {
        status: "disconnected",
        enabled: false,
        credentialsEncrypted: null,
        externalAccountId: null,
        connectedAt: null,
        lastError: null,
      },
      select: { id: true, status: true },
    });
    return NextResponse.json({ channel: { id: channel.id, status: channel.status } });
  } catch (error) {
    console.error("Disconnecting channel failed:", error);
    return NextResponse.json(
      { error: isPrismaNotFoundError(error) ? "Không tìm thấy tài khoản kênh." : "Không thể ngắt kết nối tài khoản kênh." },
      { status: isPrismaNotFoundError(error) ? 404 : 500 },
    );
  }
}
