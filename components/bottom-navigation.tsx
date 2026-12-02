"use client";

import Link from "next/link";
import {
  CalendarDays,
  ContactRound,
  FileText,
  Grid2X2,
  Inbox,
  ReceiptText,
} from "lucide-react";

const bottomLinks = [
  { label: "Liên hệ", href: "/contacts", icon: ContactRound },
  { label: "Đơn hàng", href: "/orders", icon: ReceiptText, badge: "5" },
  { label: "Tin nhắn", href: "/inbox", icon: Inbox, central: true },
  { label: "Lịch hẹn", href: "/appointments", icon: CalendarDays },
];

export default function BottomNavigation({ activePath }: { activePath: string }) {
  return (
    <nav aria-label="Điều hướng chính" className="z-20 flex h-[70px] shrink-0 items-center justify-around border-t border-[#ECEEF3] bg-white px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_rgba(25,36,64,0.06)] md:hidden">
        {bottomLinks.map(({ label, href, icon: Icon, badge, central }) => {
          const active = activePath === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-w-[54px] flex-col items-center gap-1 ${central ? "-mt-7 min-w-[60px]" : ""} ${active && !central ? "text-[#2B54C3]" : "text-[#8B91A0]"}`}
            >
              {central ? (
                <span className="relative flex h-[54px] w-[54px] items-center justify-center rounded-full bg-[#2B54C3] text-white shadow-[0_5px_13px_rgba(43,84,195,0.32)]">
                  <Icon className="h-[23px] w-[23px]" />
                  <span className="absolute -right-1 -top-1 flex h-[19px] min-w-[19px] items-center justify-center rounded-full border-2 border-white bg-[#172B68] px-1 text-[9px] font-bold text-white">7</span>
                </span>
              ) : (
                <>
                  <Icon className="h-5 w-5" />
                  {badge && <span className="absolute -right-1 top-[-3px] flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[#F04452] px-1 text-[8px] font-bold text-white">{badge}</span>}
                </>
              )}
              <span className={`text-[9px] ${active ? "font-bold" : "font-medium"}`}>{label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          data-open-more-menu
          aria-haspopup="dialog"
          aria-controls="more-menu-dialog"
          className="relative flex min-w-[54px] flex-col items-center gap-1 text-[#8B91A0]"
        >
          <Grid2X2 className="h-5 w-5" />
          <span className="absolute -right-0.5 top-[-3px] flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[#F04452] px-1 text-[8px] font-bold text-white">3</span>
          <span className="text-[9px] font-medium">Khác</span>
        </button>
    </nav>
  );
}
