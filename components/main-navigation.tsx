import {
  Activity,
  Bot,
  CalendarDays,
  ContactRound,
  FileClock,
  Inbox,
  MessageSquareText,
  Package,
  ReceiptText,
  Send,
  Settings,
  UsersRound,
  Workflow,
  Zap,
} from "lucide-react";

export const primaryLinks = [
  { label: "Tin nhắn", href: "/inbox", icon: Inbox, badge: "7" },
  { label: "Liên hệ", href: "/contacts", icon: ContactRound },
  { label: "Sản phẩm", href: "/dashboard?section=products", icon: Package },
  { label: "Đơn hàng", href: "/orders", icon: ReceiptText, badge: "5" },
  { label: "Lịch hẹn", href: "/appointments", icon: CalendarDays },
];

export const automationLinks = [
  { label: "Tự động hoá", href: "/knowledge", icon: Zap },
  { label: "Workflow", href: "/workflows", icon: Workflow },
  { label: "Trả lời nhanh", href: "/dashboard?section=quick-replies", icon: MessageSquareText },
  { label: "Chiến dịch", href: "/dashboard?section=campaigns", icon: Send },
];

export const adminLinks = [
  { label: "Kênh", href: "/channels", icon: Bot, badge: "3", alert: true },
  { label: "Đội ngũ", href: "/dashboard?section=team", icon: UsersRound },
  { label: "Báo cáo", href: "/dashboard?section=reports", icon: Activity },
  { label: "Nhật ký hoạt động", href: "/dashboard?section=activity", icon: FileClock },
  { label: "Cài đặt", href: "/settings", icon: Settings },
];
