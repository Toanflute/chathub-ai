"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Shield, Sun, UserRound, X,
  Zap, Settings,
} from "lucide-react";
import { adminLinks, automationLinks, primaryLinks } from "@/components/main-navigation";

const sidebarStorageKey = "chathub-sidebar-collapsed";
const themeEvent = "chathub:theme-changed";
const receivingEvent = "chathub:receiving-changed";

function isStandalonePath(pathname: string) {
  return pathname === "/login"
    || pathname === "/privacy"
    || pathname.startsWith("/widget/");
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [receivingEnabled, setReceivingEnabled] = useState(true);
  const [currentSearch, setCurrentSearch] = useState("");
  const needsMobileNavigation = pathname === "/knowledge" || pathname === "/workflows" || pathname.startsWith("/workflows/");

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(sidebarStorageKey) === "true");
    const savedTheme = window.localStorage.getItem("chathub-theme") === "dark";
    const savedReceiving = window.localStorage.getItem("chathub-receiving-enabled");
    setDarkMode(savedTheme);
    setReceivingEnabled(savedReceiving !== "false");
    document.documentElement.classList.toggle("dark", savedTheme);

    const handleNavigation = () => {
      if (window.matchMedia("(min-width: 1024px)").matches) {
        setCollapsed((current) => {
          window.localStorage.setItem(sidebarStorageKey, String(!current));
          return !current;
        });
      } else {
        setMobileOpen(true);
      }
    };
    const handleThemeChange = (event: Event) => {
      const enabled = (event as CustomEvent<boolean>).detail;
      if (typeof enabled !== "boolean") return;
      setDarkMode(enabled);
      document.documentElement.classList.toggle("dark", enabled);
    };
    const handleReceivingChange = (event: Event) => {
      const enabled = (event as CustomEvent<boolean>).detail;
      if (typeof enabled === "boolean") setReceivingEnabled(enabled);
    };
    window.addEventListener("chathub:open-navigation", handleNavigation);
    window.addEventListener(themeEvent, handleThemeChange);
    window.addEventListener(receivingEvent, handleReceivingChange);
    return () => {
      window.removeEventListener("chathub:open-navigation", handleNavigation);
      window.removeEventListener(themeEvent, handleThemeChange);
      window.removeEventListener(receivingEvent, handleReceivingChange);
    };
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setCurrentSearch(window.location.search);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileOpen]);

  if (isStandalonePath(pathname)) return <>{children}</>;

  function toggleCollapsed() {
    setCollapsed((current) => {
      window.localStorage.setItem(sidebarStorageKey, String(!current));
      return !current;
    });
  }

  function toggleTheme() {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle("dark", next);
    window.localStorage.setItem("chathub-theme", next ? "dark" : "light");
    window.dispatchEvent(new CustomEvent(themeEvent, { detail: next }));
  }

  function toggleReceiving() {
    const next = !receivingEnabled;
    setReceivingEnabled(next);
    window.localStorage.setItem("chathub-receiving-enabled", String(next));
    window.dispatchEvent(new CustomEvent(receivingEvent, { detail: next }));
  }

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      document.cookie = "chathub-auth=; path=/; max-age=0; SameSite=Lax";
      window.localStorage.removeItem("chathub-auth");
      window.location.replace("/login");
    }
  }

  return (
    <div className="flex h-[100dvh] min-w-0 overflow-hidden">
      <aside
        className={`hidden h-full shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 dark:border-slate-800 dark:bg-[#0F131D] lg:flex ${collapsed ? "w-16" : "w-[260px]"}`}
      >
        <div className={`flex h-14 shrink-0 items-center border-b border-slate-100 dark:border-slate-800 ${collapsed ? "justify-center" : "justify-between px-3"}`}>
          {!collapsed && <span className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">ChatHub AI</span>}
          <button
            type="button"
            onClick={toggleCollapsed}
            title={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
            aria-label={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
            aria-expanded={!collapsed}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
          </button>
        </div>
        <SidebarContents
          pathname={pathname}
          search={currentSearch}
          collapsed={collapsed}
          darkMode={darkMode}
          receivingEnabled={receivingEnabled}
          onToggleTheme={toggleTheme}
          onToggleReceiving={toggleReceiving}
          onLogout={() => void logout()}
          onNavigate={(href) => setCurrentSearch(href.split("?")[1] ? `?${href.split("?")[1]}` : "")}
        />
      </aside>

      <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
        {needsMobileNavigation && (
          <div className="flex h-12 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-[#0F131D] lg:hidden">
            <button type="button" aria-label="Mở điều hướng" onClick={() => setMobileOpen(true)} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-100">ChatHub AI</span>
          </div>
        )}
        {children}
      </div>

      <div
        aria-hidden={!mobileOpen}
        className={`fixed inset-0 z-[100] bg-slate-950/45 transition-opacity duration-200 lg:hidden ${mobileOpen ? "opacity-100" : "pointer-events-none invisible opacity-0"}`}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setMobileOpen(false);
        }}
      >
        <aside
          className={`absolute inset-y-0 left-0 flex w-[min(300px,88vw)] flex-col bg-white shadow-2xl transition-transform duration-200 dark:bg-[#0F131D] ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-100 px-4 dark:border-slate-800">
            <span className="text-sm font-bold text-slate-800 dark:text-slate-100">ChatHub AI</span>
            <button type="button" onClick={() => setMobileOpen(false)} aria-label="Đóng menu" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800">
              <X className="h-5 w-5" />
            </button>
          </div>
          <SidebarContents
            pathname={pathname}
            search={currentSearch}
            collapsed={false}
            darkMode={darkMode}
            receivingEnabled={receivingEnabled}
            onToggleTheme={toggleTheme}
            onToggleReceiving={toggleReceiving}
            onLogout={() => void logout()}
            onNavigate={(href) => {
              setCurrentSearch(href.split("?")[1] ? `?${href.split("?")[1]}` : "");
              setMobileOpen(false);
            }}
          />
        </aside>
      </div>
    </div>
  );
}

function SidebarContents({
  pathname,
  search,
  collapsed,
  darkMode,
  receivingEnabled,
  onToggleTheme,
  onToggleReceiving,
  onLogout,
  onNavigate,
}: {
  pathname: string;
  search: string;
  collapsed: boolean;
  darkMode: boolean;
  receivingEnabled: boolean;
  onToggleTheme: () => void;
  onToggleReceiving: () => void;
  onLogout: () => void;
  onNavigate?: (href: string) => void;
}) {
  return (
    <div className={`min-h-0 flex-1 overflow-y-auto ${collapsed ? "px-2 py-3" : "px-3 py-4"}`}>
      <div className={`flex items-center ${collapsed ? "justify-center" : "gap-3 px-1"}`}>
        <span title="Admin — Chủ sở hữu" className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-100 text-xs font-bold text-orange-700">
          AD<span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
        </span>
        {!collapsed && <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">Admin</p><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Chủ sở hữu</p></div>}
        {!collapsed && <button type="button" aria-label="Thông tin tài khoản" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><UserRound className="h-4 w-4" /></button>}
      </div>

      {!collapsed && (
        <div className="mt-4 grid grid-cols-2 gap-2 border-y border-slate-100 py-3 dark:border-slate-800">
          <button type="button" onClick={onToggleTheme} className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-2.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
            {darkMode ? <Moon className="h-4 w-4 text-indigo-500" /> : <Sun className="h-4 w-4 text-amber-500" />}{darkMode ? "Tối" : "Sáng"}
          </button>
          <button type="button" role="switch" aria-checked={receivingEnabled} onClick={onToggleReceiving} className="flex h-10 items-center justify-between gap-1 rounded-xl border border-slate-200 px-2 text-[9px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300">
            <span className="leading-tight">Nhận hội thoại</span>
            <span className={`relative h-[17px] w-[30px] shrink-0 rounded-full transition ${receivingEnabled ? "bg-emerald-500" : "bg-slate-300"}`}><span className={`absolute top-[2px] h-[13px] w-[13px] rounded-full bg-white transition ${receivingEnabled ? "left-[15px]" : "left-[2px]"}`} /></span>
          </button>
          <Link href="/settings?tab=permissions" onClick={() => onNavigate?.("/settings?tab=permissions")} className="flex h-9 items-center gap-2 rounded-xl border border-slate-200 px-2.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><Shield className="h-4 w-4 text-slate-400" />Bảo mật</Link>
          <button type="button" onClick={onLogout} className="flex h-9 items-center gap-2 rounded-xl border border-red-100 bg-red-50 px-2.5 text-[10px] font-semibold text-red-600 hover:bg-red-100"><LogOut className="h-4 w-4" />Đăng xuất</button>
        </div>
      )}

      <nav aria-label="Menu chính" className={collapsed ? "mt-3 space-y-1" : "mt-3 space-y-4"}>
        <SidebarSection title="MENU CHÍNH" links={primaryLinks} pathname={pathname} search={search} collapsed={collapsed} onNavigate={onNavigate} />
        <SidebarSection title="TỰ ĐỘNG HOÁ" icon={Zap} links={automationLinks} pathname={pathname} search={search} collapsed={collapsed} onNavigate={onNavigate} />
        <SidebarSection title="QUẢN TRỊ" icon={Settings} links={adminLinks} pathname={pathname} search={search} collapsed={collapsed} onNavigate={onNavigate} />
      </nav>
    </div>
  );
}

function SidebarSection({
  title,
  icon: GroupIcon,
  links,
  pathname,
  search,
  collapsed,
  onNavigate,
}: {
  title: string;
  icon?: typeof Zap;
  links: { label: string; href: string; icon: typeof Zap; badge?: string; alert?: boolean }[];
  pathname: string;
  search: string;
  collapsed: boolean;
  onNavigate?: (href: string) => void;
}) {
  return (
    <section className={collapsed ? "space-y-1" : ""}>
      {!collapsed && (
        <h2 className="mb-1.5 flex items-center gap-2 px-2 text-[9px] font-extrabold tracking-[0.12em] text-slate-400">
          {GroupIcon && <GroupIcon className="h-3.5 w-3.5" />}{title}
        </h2>
      )}
      <div className={collapsed ? "space-y-1" : "space-y-0.5"}>
        {links.map(({ label, href, icon: Icon, badge, alert }) => {
          const targetPath = href.split("?")[0];
          const query = href.includes("?") ? `?${href.split("?")[1]}` : "";
          const active = pathname === targetPath
            && (query ? search === query : targetPath !== "/dashboard" || !search)
            || (targetPath !== "/" && pathname.startsWith(`${targetPath}/`));
          return (
            <Link
              key={href}
              href={href}
              onClick={() => onNavigate?.(href)}
              aria-current={active ? "page" : undefined}
              title={collapsed ? label : undefined}
              aria-label={collapsed ? label : undefined}
              className={`relative flex min-h-10 items-center rounded-xl transition ${collapsed ? "mx-auto h-11 w-11 justify-center" : "gap-3 px-3 py-2"} ${active ? "bg-[#EEF2FC] font-semibold text-[#2B54C3] dark:bg-[#1D2A45] dark:text-blue-300" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"}`}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              {!collapsed && <span className="min-w-0 flex-1 truncate text-[11px]">{label}</span>}
              {badge && <span className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[9px] font-bold text-white ${alert ? "bg-[#F04452]" : "bg-[#2B54C3]"} ${collapsed ? "absolute right-0 top-0" : ""}`}>{badge}</span>}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
