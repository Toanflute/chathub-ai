"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Settings, X, Zap } from "lucide-react";
import { adminLinks, automationLinks } from "@/components/main-navigation";

export default function MoreMenu() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const trigger = target.closest("[data-open-more-menu]");
      const legacyTrigger = target.closest("button")?.textContent?.trim().startsWith("Khác");
      if (!trigger && !legacyTrigger) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(true);
    };
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-[110] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] transition-opacity duration-200 md:hidden sm:p-4 ${open ? "opacity-100" : "pointer-events-none invisible opacity-0"}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setOpen(false);
      }}
    >
      <section
        id="more-menu-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="more-menu-title"
        className={`flex max-h-[min(84dvh,680px)] w-full max-w-[560px] flex-col overflow-hidden rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-18px_55px_rgba(15,23,42,0.22)] transition-transform duration-200 sm:rounded-2xl ${open ? "translate-y-0" : "translate-y-full"}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 id="more-menu-title" className="text-[13px] font-extrabold tracking-[0.12em] text-slate-800">KHÁC</h2>
          <button
            type="button"
            aria-label="Đóng menu Khác"
            onClick={() => setOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
          <MenuSection title="TỰ ĐỘNG HOÁ" icon={Zap} links={automationLinks} pathname={pathname} onNavigate={() => setOpen(false)} />
          <MenuSection title="QUẢN TRỊ" icon={Settings} links={adminLinks} pathname={pathname} onNavigate={() => setOpen(false)} />
        </div>
      </section>
    </div>
  );
}

function MenuSection({
  title,
  icon: GroupIcon,
  links,
  pathname,
  onNavigate,
}: {
  title: string;
  icon: typeof Zap;
  links: { label: string; href: string; icon: typeof Zap; badge?: string; alert?: boolean }[];
  pathname: string;
  onNavigate: () => void;
}) {
  return (
    <section>
      <h3 className="mb-2.5 flex items-center gap-2 px-1 text-[10px] font-extrabold tracking-[0.12em] text-slate-500">
        <GroupIcon className="h-3.5 w-3.5" />
        {title}
      </h3>
      <div className="grid grid-cols-2 gap-2">
        {links.map(({ label, href, icon: Icon, badge, alert }) => {
          const selected = !href.includes("?") && pathname === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={selected ? "page" : undefined}
              className={`relative flex min-h-[72px] items-center gap-3 rounded-xl border px-3 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 ${selected ? "border-[#2B54C3] bg-[#F3F5F9] text-[#2B54C3]" : "border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:bg-blue-50/50"}`}
            >
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${selected ? "bg-white text-[#2B54C3]" : "bg-slate-50 text-slate-500"}`}>
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0 flex-1 text-xs font-semibold">{label}</span>
              {badge && <span className={`absolute right-2 top-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ${alert ? "bg-[#F04452]" : "bg-[#2B54C3]"}`}>{badge}</span>}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
