import { ensureLocalJsonObject } from "@/lib/local-json-store";
import { initializeLocalDatabase } from "@/lib/local-database";
import { prisma } from "@/lib/prisma";

export async function ensureWorkspaceSeed() {
  await initializeLocalDatabase();
  await ensureLocalJsonObject("settings.json", { version: 1, settings: {}, secrets: {} });
}

const inboxSamples = [
  { name: "Bùi Gia Huy", initials: "BH", avatar: "bg-rose-100 text-rose-700", channel: "WEB_CHAT", status: "open", unread: 1, labels: ["Bot"], message: "Shop ơi, đơn hàng của mình khi nào giao tới vậy ạ?", ad: false },
  { name: "Hoàng Bảo Ngọc", initials: "HN", avatar: "bg-orange-100 text-orange-700", channel: "TELEGRAM", status: "open", unread: 2, labels: ["Bot"], message: "Mình muốn hỏi thêm về sản phẩm bên shop.", ad: false },
  { name: "Phạm Hoàng Long", initials: "PL", avatar: "bg-emerald-100 text-emerald-700", channel: "MESSENGER", status: "open", unread: 2, labels: ["Gấp", "Khiếu nại"], message: "Đơn của mình đang gặp vấn đề, shop hỗ trợ giúp nhé.", ad: true },
  { name: "Nguyễn Thu Hà", initials: "NH", avatar: "bg-violet-100 text-violet-700", channel: "ZALO", status: "open", unread: 3, labels: ["Bot"], message: "Shop tư vấn giúp mình với ạ.", ad: true },
  { name: "Đỗ Khánh Linh", initials: "ĐL", avatar: "bg-teal-100 text-teal-700", channel: "WEB_CHAT", status: "open", unread: 2, labels: ["Bot", "Khách VIP"], message: "Mình là khách hàng cũ, muốn đặt thêm sản phẩm.", ad: false },
  { name: "Trần Minh Quân", initials: "TQ", avatar: "bg-amber-100 text-amber-700", channel: "MESSENGER", status: "pending", unread: 2, labels: ["Chờ đơn hàng"], message: "Shop kiểm tra giúp mình tình trạng đơn nhé.", ad: true },
  { name: "Lê Thị Mai", initials: "LM", avatar: "bg-green-100 text-green-700", channel: "TELEGRAM", status: "pending", unread: 2, labels: ["Hỏi giá sỉ", "Bot"], message: "Shop gửi mình bảng giá sỉ với ạ.", ad: false },
  { name: "Vũ Anh Tuấn", initials: "VT", avatar: "bg-blue-100 text-blue-700", channel: "WEB_CHAT", status: "resolved", unread: 0, labels: [], message: "Cảm ơn shop, mình đã nhận được hàng.", ad: false },
] as const;

export async function ensureInboxSeed() {
  await prisma.$transaction(async (transaction) => {
    const initialized = await transaction.appState.findUnique({ where: { key: "inbox-initialized" } });
    if (initialized) return;

    if (await transaction.conversation.count() === 0) {
      const sampleDate = new Date("2026-09-10T22:00:00+07:00");
      for (const sample of inboxSamples) {
        const contact = await transaction.contact.create({
          data: {
            name: sample.name,
            initials: sample.initials,
            avatar: sample.avatar,
            channel: sample.channel,
            notes: [],
          },
        });
        const conversation = await transaction.conversation.create({
          data: {
            contactId: contact.id,
            channel: sample.channel,
            status: sample.status,
            assignee: sample.ad ? "Admin" : null,
            lastReadAt: sample.unread === 0 ? new Date(sampleDate.getTime() + 60_000) : null,
            createdAt: sampleDate,
            updatedAt: sampleDate,
            metadata: {
              labels: [...sample.labels],
              ad: sample.ad,
              botEnabled: !sample.ad,
              team: "Chưa phân công",
              priority: sample.labels.some((label) => label === "Gấp") ? "Gấp" : "Bình thường",
            },
          },
        });
        const messages = Array.from({ length: Math.max(sample.unread, 1) }, (_, index) => ({
          conversationId: conversation.id,
          role: "user",
          content: index === Math.max(sample.unread, 1) - 1 ? sample.message : "Shop ơi, mình cần hỗ trợ thêm ạ.",
          createdAt: new Date(sampleDate.getTime() + index * 60_000),
        }));
        await transaction.message.createMany({ data: messages });
      }
    }

    await transaction.appState.create({ data: { key: "inbox-initialized" } });
  });
}
