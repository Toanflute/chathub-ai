import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAuthenticatedRequest } from "@/lib/api-auth";
import { decryptChannelCredentials } from "@/lib/channel-credentials";

export const runtime = "nodejs";
type Params = { params: { id: string } };
const MAX_REPLY_LENGTH = 4000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function deliverChannelReply(conversationId: string, content: string) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { channelConnection: true },
  });
  if (!conversation) return { error: "Không tìm thấy hội thoại.", status: 404 };
  const channel = conversation.channelConnection;
  if (!channel || channel.platform === "chat_plugin") return null;
  if (!channel.enabled || channel.status !== "connected") {
    return { error: "Kênh đang tắt hoặc chưa kết nối; tin nhắn chưa được gửi.", status: 409 };
  }
  const metadata = isRecord(conversation.metadata) ? conversation.metadata : {};
  const externalUserId = typeof metadata.externalUserId === "string" ? metadata.externalUserId : "";
  if (!externalUserId) return { error: "Hội thoại chưa có mã người nhận của nền tảng.", status: 409 };

  if (channel.platform === "telegram_bot" || channel.platform === "facebook" || channel.platform === "instagram" || channel.platform === "zalo_oa") {
    if (!channel.credentialsEncrypted) return { error: "Thiếu thông tin xác thực của kênh.", status: 409 };
    const credentials = decryptChannelCredentials(channel.credentialsEncrypted);
    if (typeof credentials.accessToken !== "string") return { error: "Thông tin xác thực của kênh không hợp lệ.", status: 409 };

    let response: Response;
    if (channel.platform === "telegram_bot") {
      response = await fetch(`https://api.telegram.org/bot${credentials.accessToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: externalUserId, text: content }),
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      });
    } else if (channel.platform === "zalo_oa") {
      response = await fetch("https://openapi.zalo.me/v3.0/oa/message/cs", {
        method: "POST",
        headers: { "Content-Type": "application/json", access_token: credentials.accessToken },
        body: JSON.stringify({ recipient: { user_id: externalUserId }, message: { text: content } }),
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      });
    } else {
      const accountId = channel.externalAccountId;
      if (!accountId) return { error: "Thiếu mã tài khoản Meta đã kết nối.", status: 409 };
      const version = process.env.META_GRAPH_VERSION || "v27.0";
      response = await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(accountId)}/messages?access_token=${encodeURIComponent(credentials.accessToken)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient: { id: externalUserId }, message: { text: content } }),
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      });
    }

    const result: unknown = await response.json().catch(() => null);
    if (!response.ok || (isRecord(result) && (result.error || result.ok === false))) {
      console.error("External channel rejected a reply:", channel.platform, response.status);
      return { error: `Nền tảng ${channel.platform} không nhận tin nhắn. Hãy kiểm tra quyền gửi và trạng thái kết nối.`, status: 502 };
    }
    return null;
  }

  return { error: "Nền tảng này chưa hỗ trợ gửi tin nhắn qua API chính thức.", status: 409 };
}

export async function POST(request: Request, { params }: Params) {
  if (!isAuthenticatedRequest()) return NextResponse.json({ error: "Cần đăng nhập để gửi tin nhắn." }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Nội dung yêu cầu không phải JSON hợp lệ." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || !("content" in body) || typeof body.content !== "string") {
    return NextResponse.json({ error: "Nội dung tin nhắn không hợp lệ." }, { status: 400 });
  }
  const content = body.content.trim();
  const internalNote = "internalNote" in body && body.internalNote === true;
  if (!content || content.length > MAX_REPLY_LENGTH) {
    return NextResponse.json({ error: `Tin nhắn phải có từ 1 đến ${MAX_REPLY_LENGTH} ký tự.` }, { status: 400 });
  }

  try {
    if (!internalNote) {
      const deliveryError = await deliverChannelReply(params.id, content);
      if (deliveryError) return NextResponse.json({ error: deliveryError.error }, { status: deliveryError.status });
    }
    const message = await prisma.$transaction(async (transaction) => {
      const conversation = await transaction.conversation.findUnique({ where: { id: params.id }, select: { id: true } });
      if (!conversation) return null;
      const created = await transaction.message.create({
        data: { conversationId: conversation.id, role: internalNote ? "note" : "agent", content },
      });
      await transaction.conversation.update({
        where: { id: conversation.id },
        data: internalNote
          ? { updatedAt: created.createdAt }
          : { lastReadAt: created.createdAt, status: "open", archivedAt: null },
      });
      return created;
    });
    if (!message) return NextResponse.json({ error: "Không tìm thấy hội thoại." }, { status: 404 });
    return NextResponse.json({ message: { id: message.id, role: message.role, content: message.content, createdAt: message.createdAt.toISOString() } }, { status: 201 });
  } catch (error) {
    console.error("Sending inbox message failed:", error);
    return NextResponse.json({ error: "Không thể gửi tin nhắn." }, { status: 500 });
  }
}
