"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, ArrowRight, Bell, Bot, CalendarDays, Check, Clock3, ContactRound,
  Eye, FileText, LayoutGrid, Menu, MessageCircle, Plus, Search, Send,
  SlidersHorizontal, Sparkles, X,
} from "lucide-react";
import { appointmentServices, appointmentSlots, appointmentStaff } from "@/lib/appointment-config";

type ViewMode = "Ngày" | "Tuần" | "Tháng";
type Customer = { id: string; name: string; phone: string };
type Appointment = {
  id: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  serviceName: string;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  assignedTo: string;
  status: string;
  note: string;
};
type AgentMessage = { role: "user" | "assistant"; text: string; draft?: AgentDraft | null };
type AgentDraft = {
  action: "create" | "reschedule";
  appointmentId?: string;
  customerId: string;
  serviceName: string;
  assignedTo: string;
  startsAt: string;
  note: string;
};

const formatDate = (date: Date) => new Intl.DateTimeFormat("vi-VN", { day: "numeric", month: "long", year: "numeric" }).format(date);
const dateValue = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const dayStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const statusLabels: Record<string, string> = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  completed: "Đã hoàn thành",
  cancelled: "Đã huỷ",
};

function getViewRange(date: Date, view: ViewMode) {
  const start = dayStart(date);
  if (view === "Ngày") {
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { start, end };
  }
  if (view === "Tháng") {
    const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
    return { start: monthStart, end: new Date(date.getFullYear(), date.getMonth() + 1, 1) };
  }
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return { start, end };
}

function getVisibleDays(date: Date, view: ViewMode) {
  const { start } = getViewRange(date, view);
  const count = view === "Ngày" ? 1 : view === "Tuần" ? 7 : 42;
  if (view === "Tháng") start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return Array.from({ length: count }, (_, index) => {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    return day;
  });
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

export default function CalendarPage() {
  const router = useRouter();
  const [selectedDate, setSelectedDate] = useState(() => new Date(2000, 0, 1));
  const [calendarReady, setCalendarReady] = useState(false);
  const [view, setView] = useState<ViewMode>("Tuần");
  const [showFilters, setShowFilters] = useState(false);
  const [showEnded, setShowEnded] = useState(false);
  const [employee, setEmployee] = useState("all");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [appointmentStats, setAppointmentStats] = useState({ total: 0, pending: 0, confirmed: 0 });
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);
  const [appointmentsError, setAppointmentsError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingDate, setBookingDate] = useState("2000-01-01");
  const [bookingAppointments, setBookingAppointments] = useState<Appointment[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [service, setService] = useState("");
  const [assignee, setAssignee] = useState<(typeof appointmentStaff)[number]>(appointmentStaff[0]);
  const [selectedTime, setSelectedTime] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [editingAppointmentId, setEditingAppointmentId] = useState("");
  const [agentOpen, setAgentOpen] = useState(false);
  const [agentInput, setAgentInput] = useState("");
  const [agentMessages, setAgentMessages] = useState<AgentMessage[]>([]);
  const [agentLoading, setAgentLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [realCustomers, setRealCustomers] = useState<Customer[]>([]);
  const [customerError, setCustomerError] = useState("");

  const range = useMemo(() => getViewRange(selectedDate, view), [selectedDate, view]);
  const days = useMemo(() => getVisibleDays(selectedDate, view), [selectedDate, view]);
  const appointmentsForSelectedDay = useMemo(
    () => appointments.filter((appointment) => dateValue(new Date(appointment.startsAt)) === dateValue(selectedDate)),
    [appointments, selectedDate],
  );
  const customerOptions = useMemo(() => {
    const query = customerSearch.trim().toLocaleLowerCase("vi");
    return realCustomers.filter((item) => !query || `${item.name} ${item.phone}`.toLocaleLowerCase("vi").includes(query));
  }, [customerSearch, realCustomers]);
  const rangeEndDate = new Date(range.end.getTime() - 1);
  const rangeLabel = view === "Ngày"
    ? `ngày ${formatDate(selectedDate)}`
    : view === "Tháng"
      ? new Intl.DateTimeFormat("vi-VN", { month: "long", year: "numeric" }).format(selectedDate)
      : range.start.getMonth() === rangeEndDate.getMonth() && range.start.getFullYear() === rangeEndDate.getFullYear()
        ? `${range.start.getDate()} – ${rangeEndDate.getDate()} tháng ${rangeEndDate.getMonth() + 1}, ${rangeEndDate.getFullYear()}`
        : `${formatDate(range.start)} – ${formatDate(rangeEndDate)}`;

  useEffect(() => {
    const today = new Date();
    setSelectedDate(dayStart(today));
    setBookingDate(dateValue(today));
    setCalendarReady(true);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/contacts", { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Không thể tải danh sách khách hàng.");
        return result as { contacts?: Array<{ id: string; name: string; phone: string | null }> };
      })
      .then((result) => {
        setRealCustomers((result.contacts ?? []).map((item) => ({ id: item.id, name: item.name, phone: item.phone ?? "" })));
        setCustomerError("");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setCustomerError(error instanceof Error ? error.message : "Không thể tải danh sách khách hàng.");
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!calendarReady) return;
    const controller = new AbortController();
    const params = new URLSearchParams({
      start: range.start.toISOString(),
      end: range.end.toISOString(),
      staff: employee,
      includeEnded: String(showEnded),
    });
    setAppointmentsLoading(true);
    setAppointmentsError("");
    fetch(`/api/appointments?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Không thể tải lịch hẹn.");
        return result as { appointments?: Appointment[]; stats?: { total: number; pending: number; confirmed: number } };
      })
      .then((result) => {
        setAppointments(result.appointments ?? []);
        setAppointmentStats(result.stats ?? { total: 0, pending: 0, confirmed: 0 });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setAppointmentsError(error instanceof Error ? error.message : "Không thể tải lịch hẹn.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setAppointmentsLoading(false);
      });
    return () => controller.abort();
  }, [calendarReady, employee, range.end, range.start, refreshKey, showEnded]);

  useEffect(() => {
    if (!bookingOpen || !bookingDate) return;
    const controller = new AbortController();
    const start = new Date(`${bookingDate}T00:00:00`);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    const params = new URLSearchParams({
      start: start.toISOString(),
      end: end.toISOString(),
      staff: "all",
      includeEnded: "true",
    });
    fetch(`/api/appointments?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Không thể kiểm tra khung giờ.");
        return result as { appointments?: Appointment[] };
      })
      .then((result) => setBookingAppointments(result.appointments ?? []))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setBookingAppointments([]);
        flash(error instanceof Error ? error.message : "Không thể kiểm tra khung giờ.");
      });
    return () => controller.abort();
  }, [bookingDate, bookingOpen]);

  function openMenu() { window.dispatchEvent(new Event("chathub:open-navigation")); }
  function flash(text: string) {
    setNotice(text);
    window.setTimeout(() => setNotice((current) => current === text ? "" : current), 3000);
  }
  function changeRange(amount: number) {
    const next = new Date(selectedDate);
    if (view === "Ngày") next.setDate(next.getDate() + amount);
    else if (view === "Tháng") next.setMonth(next.getMonth() + amount);
    else next.setDate(next.getDate() + amount * 7);
    setSelectedDate(next);
  }
  function openBooking(date = selectedDate) {
    setBookingDate(dateValue(date));
    setSelectedTime("");
    setEditingAppointmentId("");
    setCustomerId("");
    setCustomerSearch("");
    setService("");
    setInternalNote("");
    setBookingOpen(true);
  }
  function startNewAgentChat() {
    setAgentMessages([]);
    setAgentInput("");
  }
  function openAgentDraft(draft: AgentDraft) {
    const start = new Date(draft.startsAt);
    setBookingDate(dateValue(start));
    setCustomerId(draft.customerId);
    setCustomerSearch(realCustomers.find((item) => item.id === draft.customerId)?.name ?? "");
    setService(draft.serviceName);
    setAssignee(draft.assignedTo as (typeof appointmentStaff)[number]);
    setSelectedTime(formatTime(draft.startsAt));
    setInternalNote(draft.note);
    setEditingAppointmentId(draft.action === "reschedule" ? draft.appointmentId ?? "" : "");
    setBookingOpen(true);
    setAgentOpen(false);
  }
  async function sendAgentMessage(forcedText?: string) {
    const text = (forcedText ?? agentInput).trim();
    if (!text || agentLoading) return;
    const history = agentMessages.filter((message) => message.role === "user" || message.role === "assistant");
    if (history.filter((message) => message.role === "user").length >= 20) {
      flash("Cuộc trò chuyện đã đạt giới hạn 20 lượt. Hãy bắt đầu cuộc trò chuyện mới.");
      return;
    }
    setAgentInput("");
    setAgentMessages((current) => [...current, { role: "user", text }]);
    setAgentLoading(true);
    try {
      const response = await fetch("/api/appointments/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: history.map(({ role, text: content }) => ({ role, content })),
          rangeStart: range.start.toISOString(),
          rangeEnd: range.end.toISOString(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không thể xử lý yêu cầu với AI Agent.");
      setAgentMessages((current) => [...current, {
        role: "assistant",
        text: result.answer || "AI Agent không trả về nội dung.",
        draft: result.draft ?? null,
      }]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể xử lý yêu cầu với AI Agent.";
      setAgentMessages((current) => [...current, { role: "assistant", text: message }]);
    } finally {
      setAgentLoading(false);
    }
  }

  function isSlotBusy(slot: string) {
    if (!service) return false;
    const startsAt = new Date(`${bookingDate}T${slot}:00`);
    const selectedService = appointmentServices.find((item) => item.name === service);
    if (!selectedService) return false;
    const endsAt = new Date(startsAt.getTime() + selectedService.durationMinutes * 60_000);
    return bookingAppointments.some((appointment) => {
      if (appointment.id === editingAppointmentId || appointment.status === "cancelled" || appointment.status === "completed") return false;
      if (assignee !== "Ai cũng được" && appointment.assignedTo !== "Ai cũng được" && appointment.assignedTo !== assignee) return false;
      return startsAt < new Date(appointment.endsAt) && endsAt > new Date(appointment.startsAt);
    });
  }

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customerId || !service || !selectedTime) {
      flash("Chọn khách, dịch vụ và khung giờ trước khi tiếp tục.");
      return;
    }
    setBookingLoading(true);
    try {
      const response = await fetch(editingAppointmentId ? `/api/appointments/${editingAppointmentId}` : "/api/appointments", {
        method: editingAppointmentId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          serviceName: service,
          assignedTo: assignee,
          startsAt: new Date(`${bookingDate}T${selectedTime}:00`).toISOString(),
          note: internalNote,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không thể lưu lịch hẹn.");
      setBookingOpen(false);
      setInternalNote("");
      setRefreshKey((key) => key + 1);
      flash(editingAppointmentId ? "Đã cập nhật lịch hẹn." : "Đã lưu lịch hẹn thành công.");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Không thể lưu lịch hẹn.");
    } finally {
      setBookingLoading(false);
    }
  }

  const todayValue = dateValue(new Date());
  const visibleDayCount = appointmentsForSelectedDay.length;

  return <main className="flex min-h-[100dvh] flex-col bg-[#F4F6F9] pb-[76px] text-slate-800 lg:pb-0">
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between bg-[#131722] px-4 text-white sm:px-6 lg:pl-[276px]">
      <button onClick={openMenu} className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white" aria-label="Mở menu"><Menu className="h-5 w-5" /></button>
      <h1 className="absolute left-1/2 -translate-x-1/2 text-base font-semibold lg:left-[calc(50%+130px)]">Lịch hẹn</h1>
      <div className="flex items-center gap-1">
        <button aria-label="Tìm kiếm" onClick={() => document.dispatchEvent(new MouseEvent("click", { bubbles: true }))} className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white"><Search className="h-[18px] w-[18px]" /></button>
        <button aria-label="Thông báo" className="relative rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white"><Bell className="h-[18px] w-[18px]" /><span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">3</span></button>
      </div>
    </header>
    <div className="flex shrink-0 items-center justify-center gap-2 border-b border-[#E6C994] bg-[#FDF6E7] px-3 py-2 text-center text-xs text-[#73521C] sm:text-[13px]"><Eye className="h-4 w-4 shrink-0" /><span>Bản demo — bạn xem được mọi thứ nhưng không thêm, sửa hay xoá dữ liệu.</span></div>

    <section className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:py-7 lg:pl-[284px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-[22px] font-bold tracking-tight text-slate-900 sm:text-2xl">Lịch hẹn</h2><p className="mt-1 text-xs text-slate-500">Theo dõi lịch và khung giờ của đội ngũ.</p></div>
        <div className="flex items-center gap-2">
          <button onClick={() => setAgentOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"><Sparkles className="h-4 w-4 text-violet-500" />Hỏi AI Agent</button>
          <button onClick={() => openBooking()} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#2B54C3] px-3.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"><Plus className="h-4 w-4" />Đặt lịch</button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2.5 sm:gap-4">
        {[
          ["Tổng lịch", appointmentStats.total, "bg-blue-50 text-blue-600", CalendarDays],
          ["Chờ xác nhận", appointmentStats.pending, "bg-amber-50 text-amber-600", Clock3],
          ["Đã xác nhận", appointmentStats.confirmed, "bg-emerald-50 text-emerald-600", Check],
        ].map(([label, count, color, Icon]) => {
          const Symbol = Icon as typeof CalendarDays;
          return <article key={label as string} className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
            <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${color as string}`}><Symbol className="h-4 w-4" /></span>
            <p className="mt-3 text-[10px] font-medium text-slate-500 sm:text-xs">{label as string}</p>
            <p className="mt-0.5 text-xl font-bold text-slate-900 sm:text-2xl">{count as number}</p>
          </article>;
        })}
      </div>

      <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:px-5">
          <div className="flex items-center gap-2">
            <button onClick={() => changeRange(-1)} aria-label="Khoảng thời gian trước" className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><ArrowLeft className="h-4 w-4" /></button>
            <button onClick={() => setSelectedDate(dayStart(new Date()))} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50">Hôm nay</button>
            <button onClick={() => changeRange(1)} aria-label="Khoảng thời gian tiếp theo" className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><ArrowRight className="h-4 w-4" /></button>
            <h3 className="ml-1 text-xs font-bold text-slate-800 sm:ml-2 sm:text-sm">{rangeLabel}</h3>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Chế độ xem lịch">
              {(["Ngày", "Tuần", "Tháng"] as const).map((item) => <button key={item} role="tab" aria-selected={view === item} onClick={() => setView(item)} className={`rounded-md px-2.5 py-1.5 text-[10px] font-semibold sm:px-3 sm:text-xs ${view === item ? "bg-white text-[#2B54C3] shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>{item}</button>)}
            </div>
            <button onClick={() => setShowFilters((value) => !value)} aria-label="Tuỳ chọn bộ lọc" className={`rounded-lg border p-2 ${showFilters ? "border-blue-200 bg-blue-50 text-[#2B54C3]" : "border-slate-200 text-slate-500 hover:bg-slate-50"}`}><SlidersHorizontal className="h-4 w-4" /></button>
          </div>
        </header>
        {showFilters && <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-slate-50/60 px-4 py-3 sm:px-5">
          <label className="flex items-center gap-2 text-[11px] font-medium text-slate-600">Chọn ngày<input type="date" value={dateValue(selectedDate)} onChange={(event) => { if (event.target.value) setSelectedDate(new Date(`${event.target.value}T12:00:00`)); }} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px]" /></label>
          <label className="flex items-center gap-2 text-[11px] font-medium text-slate-600">Nhân viên<select value={employee} onChange={(event) => setEmployee(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px]"><option value="all">Tất cả nhân viên</option>{appointmentStaff.map((staff) => <option key={staff} value={staff}>{staff}</option>)}</select></label>
          <label className="inline-flex items-center gap-2 text-[11px] text-slate-600"><input type="checkbox" checked={showEnded} onChange={(event) => setShowEnded(event.target.checked)} className="accent-[#2B54C3]" />Hiện lịch đã kết thúc</label>
        </div>}
        <div className={`${view === "Tháng" ? "grid grid-cols-7" : "flex"} inbox-scrollbar gap-2 overflow-x-auto border-b border-slate-100 px-4 py-3 sm:px-5`}>
          {days.map((date) => {
            const isSelected = dateValue(date) === dateValue(selectedDate);
            const isToday = dateValue(date) === todayValue;
            const outsideMonth = view === "Tháng" && date.getMonth() !== selectedDate.getMonth();
            return <div key={date.toISOString()} className={`min-w-[48px] flex-1 rounded-xl border px-2 py-1.5 text-center transition sm:min-w-[66px] ${isSelected ? "border-[#2B54C3] bg-[#2B54C3] text-white shadow-sm" : "border-transparent bg-slate-50 text-slate-600 hover:border-blue-200 hover:bg-blue-50"} ${outsideMonth ? "opacity-45" : ""}`}>
              <button onClick={() => setSelectedDate(date)} className="w-full rounded-lg py-1" aria-pressed={isSelected}>
                <span className={`block text-[10px] ${isSelected ? "text-blue-100" : "text-slate-400"}`}>{new Intl.DateTimeFormat("vi-VN", { weekday: "short" }).format(date)}</span>
                <span className="mt-1 block text-base font-bold">{date.getDate()}</span>
                {isToday && <span className={`mt-0.5 block text-[9px] ${isSelected ? "text-blue-100" : "text-[#2B54C3]"}`}>Hôm nay</span>}
              </button>
              <button onClick={() => openBooking(date)} aria-label={`Thêm lịch ngày ${date.getDate()}`} className={`mx-auto mt-1 flex h-5 w-5 items-center justify-center rounded-full ${isSelected ? "bg-white/15" : "bg-white text-[#2B54C3] shadow-sm"}`}><Plus className="h-3 w-3" /></button>
            </div>;
          })}
        </div>
        <div className="min-h-[210px] px-4 py-5 sm:px-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800">{formatDate(selectedDate)} <span className="font-normal text-slate-400">· {visibleDayCount} cuộc hẹn</span></h3>
            <button onClick={() => openBooking(selectedDate)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"><Plus className="h-3.5 w-3.5" />Thêm lịch</button>
          </div>
          {appointmentsLoading && <p className="py-8 text-center text-xs text-slate-400">Đang tải lịch hẹn...</p>}
          {!appointmentsLoading && appointmentsError && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-700">{appointmentsError}<button onClick={() => setRefreshKey((key) => key + 1)} className="ml-2 font-semibold underline">Thử lại</button></div>}
          {!appointmentsLoading && !appointmentsError && !visibleDayCount && <div className="flex flex-col items-center justify-center py-8 text-center"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#2B54C3]"><CalendarDays className="h-6 w-6" /></span><p className="mt-3 text-sm font-semibold text-slate-700">0 cuộc hẹn</p><p className="mt-1 text-xs text-slate-400">Chưa có lịch hẹn nào trong ngày {formatDate(selectedDate)}.</p></div>}
          {!appointmentsLoading && !appointmentsError && visibleDayCount > 0 && <div className="space-y-2">
            {appointmentsForSelectedDay.map((appointment) => <article key={appointment.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3 sm:p-4">
              <span className="w-14 shrink-0 text-sm font-bold text-[#2B54C3]">{formatTime(appointment.startsAt)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-800">{appointment.customerName} <span className="font-normal text-slate-400">· {appointment.serviceName}</span></p>
                <p className="mt-1 text-[11px] text-slate-500">{appointment.assignedTo}{appointment.note ? ` · ${appointment.note}` : ""}</p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${appointment.status === "confirmed" ? "bg-emerald-50 text-emerald-700" : appointment.status === "pending" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"}`}>{statusLabels[appointment.status] ?? appointment.status}</span>
            </article>)}
          </div>}
        </div>
      </section>
      {notice && <div role="status" className="fixed bottom-20 left-1/2 z-[100] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-xl lg:bottom-5">{notice}</div>}
    </section>

    <nav className="fixed inset-x-0 bottom-0 z-20 flex h-[66px] items-end justify-around border-t border-slate-200 bg-white px-1 pb-1 shadow-[0_-5px_20px_rgba(15,23,42,0.04)] lg:hidden" aria-label="Điều hướng chính">
      <button onClick={() => router.push("/contacts")} className="flex w-1/5 flex-col items-center gap-1 pb-1 text-slate-400"><ContactRound className="h-[19px] w-[19px]" /><span className="text-[9px]">Liên hệ</span></button>
      <button onClick={() => router.push("/orders")} className="relative flex w-1/5 flex-col items-center gap-1 pb-1 text-slate-400"><FileText className="h-[19px] w-[19px]" /><span className="text-[9px]">Đơn hàng</span><span className="absolute left-[58%] top-[-2px] flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[8px] font-bold text-white">5</span></button>
      <button onClick={() => router.push("/dashboard")} className="relative flex w-1/5 flex-col items-center pb-1 text-[#2B54C3]"><span className="absolute -top-7 flex h-[52px] w-[52px] items-center justify-center rounded-full border-[4px] border-white bg-[#2B54C3] text-white shadow-lg"><MessageCircle className="h-6 w-6" /></span><span className="relative mt-[29px] text-[9px]">Tin nhắn</span><span className="absolute right-[14%] top-[-29px] flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-blue-800 px-1 text-[8px] font-bold text-white">7</span></button>
      <button onClick={() => setSelectedDate(dayStart(new Date()))} className="flex w-1/5 flex-col items-center gap-1 pb-1 text-[#2B54C3]"><CalendarDays className="h-[19px] w-[19px]" /><span className="text-[9px] font-semibold">Lịch hẹn</span></button>
      <button onClick={openMenu} className="relative flex w-1/5 flex-col items-center gap-1 pb-1 text-slate-400"><LayoutGrid className="h-[19px] w-[19px]" /><span className="text-[9px]">Khác</span><span className="absolute left-[58%] top-[-2px] flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[8px] font-bold text-white">3</span></button>
    </nav>

    {agentOpen && <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !agentLoading) setAgentOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="agent-title" className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <header className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><Sparkles className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1"><h2 id="agent-title" className="text-base font-bold text-slate-900">AI Agent lịch hẹn ✨</h2><p className="mt-1 text-xs leading-5 text-slate-500">Hỏi về lịch, hoặc nhờ Agent điền sẵn một thao tác để bạn duyệt.</p></div>
          <button onClick={() => setAgentOpen(false)} aria-label="Đóng AI Agent" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </header>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3"><p className="text-[11px] text-slate-500">Agent chỉ nhìn khoảng ngày bạn đang mở.</p><button onClick={startNewAgentChat} className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2B54C3] hover:text-blue-700"><Plus className="h-3.5 w-3.5" />Cuộc trò chuyện mới</button></div>
        <div className="inbox-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
          {!agentMessages.length && <div className="rounded-2xl border border-violet-100 bg-violet-50/60 p-4">
            <div className="flex items-center gap-2"><Bot className="h-4 w-4 text-violet-600" /><h3 className="text-sm font-bold text-slate-800">Agent đọc được lịch của bạn</h3></div>
            <p className="mt-2 text-xs leading-5 text-slate-600">Hỏi ai tới lúc mấy giờ, khung nào còn trống, hay nhờ đặt và dời một cuộc hẹn. Agent không tự lưu gì — nó điền sẵn form để bạn đọc lại rồi bấm.</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-3">{[["Xem chỗ trống", "Khung nào của ngày mai còn nhận khách."], ["Đặt lịch", "Điền sẵn form đặt cho một khách."], ["Dời giờ", "Chuyển một cuộc hẹn sang khung khác."]].map(([title, description]) => <button key={title} onClick={() => { setAgentInput(title === "Xem chỗ trống" ? "Ngày mai còn khung nào còn trống?" : title === "Đặt lịch" ? "Đặt lịch cho một khách" : "Dời giờ một cuộc hẹn"); void sendAgentMessage(title === "Xem chỗ trống" ? "Ngày mai còn khung nào còn trống?" : title === "Đặt lịch" ? "Đặt lịch cho một khách" : "Dời giờ một cuộc hẹn"); }} className="rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-blue-200 hover:bg-blue-50/40"><span className="block text-xs font-semibold text-slate-800">{title}</span><span className="mt-1 block text-[10px] leading-4 text-slate-500">{description}</span></button>)}</div>
          </div>}
          {agentMessages.map((message, index) => <div key={`${index}-${message.role}`} className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-5 ${message.role === "user" ? "ml-auto bg-[#2B54C3] text-white" : "mr-auto border border-slate-200 bg-slate-50 text-slate-700"}`}>
            <p className="whitespace-pre-wrap">{message.text}</p>
            {message.draft && <button onClick={() => openAgentDraft(message.draft!)} className="mt-2 rounded-lg bg-[#2B54C3] px-3 py-2 text-[11px] font-semibold text-white hover:bg-blue-700">Xem và duyệt bản nháp</button>}
          </div>)}
          {agentLoading && <p className="mr-auto rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">AI Agent đang xem lịch...</p>}
        </div>
        <form onSubmit={(event) => { event.preventDefault(); void sendAgentMessage(); }} className="border-t border-slate-100 p-4">
          <div className="flex items-end gap-2"><textarea rows={2} maxLength={4000} value={agentInput} onChange={(event) => setAgentInput(event.target.value)} placeholder="Ví dụ: mai còn khung nào còn trống?" className="min-h-[58px] flex-1 resize-none rounded-xl border border-slate-200 px-3 py-2.5 text-xs outline-none placeholder:text-slate-400 focus:border-blue-300 focus:ring-2 focus:ring-blue-100" /><button type="submit" disabled={!agentInput.trim() || agentLoading} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#2B54C3] px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"><Send className="h-3.5 w-3.5" />Gửi</button></div>
          <div className="mt-1.5 flex justify-between text-[10px] text-slate-400"><span>{agentInput.length}/4000 ký tự</span><span>Mỗi cuộc trò chuyện tối đa 20 lượt.</span></div>
        </form>
      </section>
    </div>}

    {bookingOpen && <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setBookingOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="booking-title" className="inbox-scrollbar max-h-[94dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 id="booking-title" className="text-base font-bold text-slate-900">{editingAppointmentId ? "Dời lịch hẹn" : "Đặt lịch hẹn"}</h2><p className="mt-1 text-xs text-slate-500">Chọn khách hàng, sau đó chọn một khung giờ khả dụng.</p></div><button type="button" onClick={() => setBookingOpen(false)} aria-label="Đóng" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button></header>
        <form id="booking-form" onSubmit={submitBooking} className="space-y-4 p-5">
          <div><h3 className="mb-2 text-xs font-bold text-slate-800">Khách hàng & dịch vụ</h3>
            <label className="block text-xs font-medium text-slate-600">Tìm khách<input type="search" value={customerSearch} onChange={(event) => { setCustomerSearch(event.target.value); setCustomerId(""); }} placeholder="Nhập tên hoặc số điện thoại" className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-xs" /></label>
            <p className="mt-1 text-[10px] text-slate-400">Nhập ít nhất 2 ký tự để tìm khách hàng.</p>
            {customerSearch.trim().length >= 2 && <div className="mt-2 max-h-32 overflow-y-auto rounded-lg border border-slate-200">
              {customerOptions.length ? customerOptions.map((item) => <button type="button" key={item.id} onClick={() => { setCustomerId(item.id); setCustomerSearch(item.name); }} className={`block w-full px-3 py-2 text-left text-xs hover:bg-blue-50 ${customerId === item.id ? "bg-blue-50 text-[#2B54C3]" : ""}`}>{item.name}{item.phone ? ` · ${item.phone}` : ""}</button>) : <p className="px-3 py-2 text-xs text-slate-400">{customerError || "Không tìm thấy khách hàng."}</p>}
            </div>}
            {customerError && <p role="alert" className="mt-1 text-[10px] text-red-600">{customerError}</p>}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-slate-600">Khách<select required value={customerId} onChange={(event) => { setCustomerId(event.target.value); const selected = realCustomers.find((item) => item.id === event.target.value); setCustomerSearch(selected?.name ?? ""); }} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-xs"><option value="">Chọn khách</option>{realCustomers.map((item) => <option key={item.id} value={item.id}>{item.name}{item.phone ? ` · ${item.phone}` : ""}</option>)}</select></label>
              <label className="text-xs font-medium text-slate-600">Dịch vụ<select required value={service} onChange={(event) => { setService(event.target.value); setSelectedTime(""); }} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-xs"><option value="">Chọn dịch vụ</option>{appointmentServices.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label>
            </div>
          </div>
          <div><h3 className="mb-2 text-xs font-bold text-slate-800">Thời gian & người phụ trách</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-slate-600">Ngày hẹn<input type="date" required value={bookingDate} onChange={(event) => { setBookingDate(event.target.value); setSelectedTime(""); }} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-xs" /></label>
              <label className="text-xs font-medium text-slate-600">Người phụ trách<select value={assignee} onChange={(event) => setAssignee(event.target.value as (typeof appointmentStaff)[number])} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-xs">{appointmentStaff.map((staff) => <option key={staff}>{staff}</option>)}</select></label>
            </div>
            <p className="mt-3 text-xs font-medium text-slate-600">Khung giờ</p>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">{appointmentSlots.map((slot) => {
              const busy = isSlotBusy(slot);
              return <button type="button" key={slot} disabled={busy} onClick={() => setSelectedTime(slot)} className={`rounded-lg border px-2 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-300 ${selectedTime === slot ? "border-[#2B54C3] bg-blue-50 text-[#2B54C3]" : "border-slate-200 text-slate-600 hover:border-blue-200"}`}>{slot}{busy ? " · Bận" : ""}</button>;
            })}</div>
          </div>
          <label className="block text-xs font-medium text-slate-600">Ghi chú<textarea rows={3} value={internalNote} onChange={(event) => setInternalNote(event.target.value)} placeholder="Ghi cho nhân viên đọc, khách không thấy" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" /></label>
        </form>
        <footer className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4"><button type="button" onClick={() => setBookingOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600">Đóng</button><button type="submit" form="booking-form" disabled={bookingLoading} className="rounded-lg bg-[#2B54C3] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{bookingLoading ? "Đang lưu..." : editingAppointmentId ? "Lưu thay đổi" : "Đặt lịch"}</button></footer>
      </section>
    </div>}
  </main>;
}
