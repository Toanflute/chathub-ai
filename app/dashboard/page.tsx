import { redirect } from "next/navigation";

export const metadata = {
  title: "Tin nhắn | ChatHub AI",
  description: "Quản lý hội thoại khách hàng trong ChatHub AI.",
};

export default function DashboardPage({ searchParams }: {
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams ?? {})) {
    if (key !== "conversation" && key !== "channel") continue;
    for (const item of Array.isArray(value) ? value : value ? [value] : []) query.append(key, item);
  }
  redirect(`/inbox${query.size ? `?${query.toString()}` : ""}`);
}
