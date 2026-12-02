import { prisma } from "@/lib/prisma";

type IncomingMessage = {
  channelId: string;
  channel: "MESSENGER" | "INSTAGRAM" | "TELEGRAM" | "ZALO" | "DISCORD";
  externalUserId: string;
  externalMessageId: string;
  externalTargetId?: string;
  name: string;
  text: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length > 1
    ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toLocaleUpperCase("vi")
    : (parts[0]?.slice(0, 2) ?? "KH").toLocaleUpperCase("vi");
}

export async function saveIncomingChannelMessage(input: IncomingMessage) {
  const conversations = await prisma.conversation.findMany({
    where: { channelConnectionId: input.channelId },
    include: { messages: true },
  });
  const conversation = conversations.find((item) => {
    const metadata = isRecord(item.metadata) ? item.metadata : {};
    return metadata.externalUserId === input.externalUserId;
  });

  if (conversation) {
    const duplicate = conversation.messages.some((message) => {
      const metadata = isRecord(message.metadata) ? message.metadata : {};
      return metadata.externalMessageId === input.externalMessageId;
    });
    if (duplicate) return { duplicate: true };
  }

  const now = new Date();
  let targetConversationId = conversation?.id;
  if (!targetConversationId) {
    const contact = await prisma.contact.create({
      data: { name: input.name, initials: initialsFor(input.name), channel: input.channel },
    });
    const createdConversation = await prisma.conversation.create({
      data: {
        channel: input.channel,
        channelConnectionId: input.channelId,
        contactId: contact.id,
        status: "open",
        metadata: {
          labels: ["Bot"],
          botEnabled: true,
          team: "Chưa phân công",
          priority: "Bình thường",
          externalUserId: input.externalUserId,
          ...(input.externalTargetId ? { externalTargetId: input.externalTargetId } : {}),
        },
      },
    });
    targetConversationId = createdConversation.id;
  }

  await prisma.$transaction(async (transaction) => {
    await transaction.message.create({
      data: {
        conversationId: targetConversationId,
        role: "user",
        content: input.text,
        metadata: { externalMessageId: input.externalMessageId },
        createdAt: now,
      },
    });
    await transaction.conversation.update({
      where: { id: targetConversationId },
      data: { updatedAt: now, archivedAt: null },
    });
  });
  return { duplicate: false };
}
