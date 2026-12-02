import type { Metadata } from "next";
import "@xyflow/react/dist/style.css";
import AppShell from "@/components/app-shell";
import MoreMenu from "@/components/more-menu";
import "./globals.css";

export const metadata: Metadata = {
  title: "ChatHub AI",
  description: "AI-powered customer support and workflow automation.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body><AppShell>{children}</AppShell><MoreMenu /></body>
    </html>
  );
}
