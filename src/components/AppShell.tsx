"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  BookOpen,
  Users,
  CheckSquare,
  UserCog,
  FileSpreadsheet,
  LogOut,
  Bell,
  AlertTriangle,
  KeyRound,
  CalendarDays,
  UsersRound,
  Megaphone,
  ClipboardCheck,
  UserSearch,
  FolderKanban,
  X,
} from "lucide-react";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phone?: string | null;
  role: "ADMIN" | "ACADEMIC_AFFAIRS" | "MANAGEMENT_TEAM" | "CONSULTANT" | "TA";
  mustChangePassword: boolean;
}

interface WarningItem {
  id: string;
  level: string;
  title: string;
  message: string;
  createdAt: string;
  issuedBy?: { fullName: string };
  class?: { classCode: string } | null;
}

interface OverdueTaskItem {
  id: string;
  title: string;
  dueAt: string;
  class?: { classCode: string } | null;
}

interface AnnouncementItem {
  id: string;
  title: string;
  content: string;
  priority: string;
  createdAt: string;
  createdBy?: { fullName: string };
}

const ROLE_BADGE: Record<string, { label: string; cls: string }> = {
  ADMIN: { label: "Admin", cls: "bg-slate-900 text-white" },
  ACADEMIC_AFFAIRS: { label: "Phòng Giáo vụ", cls: "bg-indigo-100 text-indigo-800" },
  MANAGEMENT_TEAM: { label: "Tổ Quản lý", cls: "bg-emerald-100 text-emerald-800" },
  CONSULTANT: { label: "Tư vấn cơ sở", cls: "bg-sky-100 text-sky-800" },
  TA: { label: "Trợ giảng", cls: "bg-amber-100 text-amber-800" },
};

interface AbsenceAlertItem {
  scope: string;
  absencePct: number;
  thresholdPct: number;
  absentCount: number;
  totalCount: number;
}

interface CachedAuth {
  user: AuthUser;
  unreadWarnings: WarningItem[];
  overdueTasks: OverdueTaskItem[];
  unreadAnnouncements: AnnouncementItem[];
  absenceAlerts: AbsenceAlertItem[];
  fetchedAt: number;
}

let authMemoryCache: CachedAuth | null = null;

export default function AppShell({
  children,
}: {
  children: (user: AuthUser) => React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(() => authMemoryCache?.user ?? null);
  const [loading, setLoading] = useState<boolean>(() => !authMemoryCache);
  const [unreadWarnings, setUnreadWarnings] = useState<WarningItem[]>(
    () => authMemoryCache?.unreadWarnings ?? []
  );
  const [overdueTasks, setOverdueTasks] = useState<OverdueTaskItem[]>(
    () => authMemoryCache?.overdueTasks ?? []
  );
  const [unreadAnnouncements, setUnreadAnnouncements] = useState<AnnouncementItem[]>(
    () => authMemoryCache?.unreadAnnouncements ?? []
  );
  const [absenceAlerts, setAbsenceAlerts] = useState<AbsenceAlertItem[]>(
    () => authMemoryCache?.absenceAlerts ?? []
  );
  const [showAlertPopup, setShowAlertPopup] = useState(false);
  const [showAnnouncementPopup, setShowAnnouncementPopup] = useState(false);

  const [showPwModal, setShowPwModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");

  useEffect(() => {
    let active = true;
    async function loadMe() {
      // Nếu đã có cache mới trong vòng 60 giây, không cần chặn hiển thị hay gọi lại liên tục
      if (authMemoryCache && Date.now() - authMemoryCache.fetchedAt < 60_000) {
        setLoading(false);
        return;
      }
      try {
        const res = await fetch("/api/auth/me");
        if (!res.ok) {
          authMemoryCache = null;
          router.replace("/login");
          return;
        }
        const data = await res.json();
        if (!active) return;
        authMemoryCache = {
          user: data.user,
          unreadWarnings: data.unreadWarnings || [],
          overdueTasks: data.overdueTasks || [],
          unreadAnnouncements: data.unreadAnnouncements || [],
          absenceAlerts: data.absenceAlerts || [],
          fetchedAt: Date.now(),
        };
        setUser(data.user);
        setUnreadWarnings(authMemoryCache.unreadWarnings);
        setOverdueTasks(authMemoryCache.overdueTasks);
        setUnreadAnnouncements(authMemoryCache.unreadAnnouncements);
        setAbsenceAlerts(authMemoryCache.absenceAlerts);

        if (data.user.mustChangePassword) {
          setShowPwModal(true);
        } else if (data.unreadAnnouncements?.length > 0) {
          setShowAnnouncementPopup(true);
        } else if (
          (data.unreadWarnings?.length > 0 ||
            data.overdueTasks?.length > 0 ||
            data.absenceAlerts?.length > 0) &&
          !sessionStorage.getItem("qltg_alert_dismissed")
        ) {
          setShowAlertPopup(true);
        }
      } catch {
        authMemoryCache = null;
        router.replace("/login");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadMe();
    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogout() {
    authMemoryCache = null;
    sessionStorage.removeItem("qltg_alert_dismissed");
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwErr("");
    setPwMsg("");
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      setPwErr(data.error || "Đổi mật khẩu thất bại");
      return;
    }
    setPwMsg("Đổi mật khẩu thành công!");
    setCurrentPassword("");
    setNewPassword("");
    if (user) setUser({ ...user, mustChangePassword: false });
    setTimeout(() => {
      setShowPwModal(false);
      setPwMsg("");
    }, 900);
  }

  async function handleConfirmAnnouncements() {
    const ids = unreadAnnouncements.map((a) => a.id);
    if (ids.length > 0) {
      await fetch("/api/announcements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ announcementIds: ids }),
      });
    }
    setUnreadAnnouncements([]);
    if (authMemoryCache) authMemoryCache.unreadAnnouncements = [];
    setShowAnnouncementPopup(false);
    if (
      (unreadWarnings.length > 0 || overdueTasks.length > 0 || absenceAlerts.length > 0) &&
      !sessionStorage.getItem("qltg_alert_dismissed")
    ) {
      setShowAlertPopup(true);
    }
  }

  async function handleMarkAllRead() {
    await fetch("/api/warnings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    setUnreadWarnings([]);
    if (authMemoryCache) authMemoryCache.unreadWarnings = [];
    sessionStorage.setItem("qltg_alert_dismissed", "1");
    setShowAlertPopup(false);
  }

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-orange-50/40">
        <div className="text-sm text-orange-700 font-medium animate-pulse">Đang tải hệ thống TITAN EDUCATION...</div>
      </div>
    );
  }

  const isManager =
    user.role === "ADMIN" || user.role === "ACADEMIC_AFFAIRS" || user.role === "MANAGEMENT_TEAM";
  const isAdminOrAcademic = user.role === "ADMIN" || user.role === "ACADEMIC_AFFAIRS";
  const isConsultant = user.role === "CONSULTANT";

  const navItems = [
    { href: "/", label: "Tổng quan", icon: LayoutDashboard, show: true },
    { href: "/schedule", label: "Thời khóa biểu", icon: CalendarDays, show: true },
    { href: "/classes", label: user.role === "TA" ? "Lớp của tôi" : "Lớp học", icon: BookOpen, show: true },
    { href: "/timesheet", label: "Chấm công & Dạy thay", icon: ClipboardCheck, show: true },
    { href: "/tas", label: "Tra cứu Trợ giảng", icon: UserSearch, show: user.role !== "TA" },
    { href: "/exam-templates", label: "Kho Biểu mẫu thi", icon: FolderKanban, show: isManager },
    { href: "/meetings", label: "Lịch họp TG", icon: UsersRound, show: !isConsultant },
    { href: "/students", label: "Học sinh", icon: Users, show: true },
    { href: "/tasks", label: "Nhiệm vụ & Cảnh báo", icon: CheckSquare, show: !isConsultant },
    { href: "/staff", label: "Nhân sự & Lịch nghỉ", icon: UserCog, show: isManager },
    { href: "/import", label: "Import / Export", icon: FileSpreadsheet, show: isAdminOrAcademic },
  ].filter((i) => i.show);

  const badge = ROLE_BADGE[user.role];
  const alertCount = unreadWarnings.length + overdueTasks.length + absenceAlerts.length;

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-orange-100 z-20">
        <div className="h-16 flex items-center px-4 border-b border-orange-100">
          <Link href="/" className="flex items-center gap-2 w-full">
            <img
              src="/logo-titan-horizontal.png"
              alt="TITAN EDUCATION"
              className="h-10 w-auto max-w-[210px] object-contain"
            />
          </Link>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? "bg-orange-50 text-orange-700 font-semibold border border-orange-200/70"
                    : "text-slate-600 hover:bg-orange-50/50 hover:text-orange-700"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2">
          <div className="px-3 py-2 rounded-xl bg-slate-50">
            <div className="text-sm font-semibold text-slate-900 truncate">{user.fullName}</div>
            <div className="text-xs text-slate-500 truncate">{user.email}</div>
            <span className={`inline-block mt-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${badge.cls}`}>
              {badge.label}
            </span>
          </div>
          <div className="flex gap-1.5">
            <button
              onClick={() => setShowPwModal(true)}
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              <KeyRound className="w-3.5 h-3.5" /> Đổi MK
            </button>
            <button
              onClick={handleLogout}
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" /> Đăng xuất
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-20 bg-white border-b border-orange-100 px-3.5 h-14 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 min-w-0">
          <img
            src="/logo-titan-horizontal.png"
            alt="TITAN EDUCATION"
            className="h-8 w-auto max-w-[140px] object-contain"
          />
        </Link>
        <div className="flex items-center gap-2">
          {alertCount > 0 && (
            <button
              onClick={() => setShowAlertPopup(true)}
              className="relative p-2 rounded-lg bg-red-50 text-red-600"
              aria-label="Cảnh báo"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                {alertCount}
              </span>
            </button>
          )}
          <button
            onClick={() => setShowPwModal(true)}
            className="p-2 rounded-lg bg-slate-100 text-slate-700"
            aria-label="Đổi mật khẩu"
          >
            <KeyRound className="w-4 h-4" />
          </button>
          <button
            onClick={handleLogout}
            className="p-2 rounded-lg bg-red-50 text-red-600"
            aria-label="Đăng xuất"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 pb-20 md:pb-8">
        {/* Banner cảnh báo nổi bật nếu có việc trễ hạn */}
        {alertCount > 0 && (
          <div className="bg-red-600 text-white px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Bạn có{" "}
                {absenceAlerts.length > 0 && (
                  <strong>{absenceAlerts.length} cảnh báo vượt % vắng cho phép • </strong>
                )}
                <strong>{overdueTasks.length} nhiệm vụ trễ hạn</strong> và{" "}
                <strong>{unreadWarnings.length} cảnh báo/nhắc nhở mới</strong>.
              </span>
            </div>
            <button
              onClick={() => setShowAlertPopup(true)}
              className="shrink-0 px-3 py-1 rounded-lg bg-white text-red-700 font-semibold text-xs hover:bg-red-50"
            >
              Xem ngay
            </button>
          </div>
        )}

        <div className="max-w-7xl mx-auto p-4 sm:p-6">{children(user)}</div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 z-20 flex justify-around py-1.5 safe-bottom">
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[11px] font-medium ${
                active ? "text-orange-600 font-semibold" : "text-slate-500"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[68px]">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Popup Thông báo chung từ Phòng Giáo vụ (hiện ngay khi đăng nhập) */}
      {showAnnouncementPopup && unreadAnnouncements.length > 0 && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border-2 border-orange-300">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                <Megaphone className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-lg text-slate-900">Thông báo từ Phòng Giáo vụ</h3>
                <p className="text-xs text-slate-500">TITAN EDUCATION • Vui lòng đọc kỹ trước khi làm việc</p>
              </div>
            </div>

            <div className="space-y-3 max-h-80 overflow-y-auto">
              {unreadAnnouncements.map((ann) => (
                <div
                  key={ann.id}
                  className={`p-4 rounded-xl border ${
                    ann.priority === "URGENT"
                      ? "bg-red-50 border-red-200"
                      : "bg-orange-50/70 border-orange-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 text-sm">{ann.title}</span>
                    {ann.priority === "URGENT" && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white">
                        KHẨN
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-slate-700 whitespace-pre-wrap mt-1.5">{ann.content}</div>
                  <div className="text-[11px] text-slate-500 mt-2">
                    Gửi bởi: <strong>{ann.createdBy?.fullName}</strong> •{" "}
                    {new Date(ann.createdAt).toLocaleString("vi-VN")}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={handleConfirmAnnouncements}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-orange-600 text-white font-semibold text-sm hover:bg-orange-700"
              >
                Đã đọc & Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup Cảnh báo khi đăng nhập */}
      {showAlertPopup && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-red-200">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5 text-red-600">
                <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">Thông báo & Cảnh báo trễ hạn</h3>
                  <p className="text-xs text-slate-500">Vui lòng kiểm tra và xử lý sớm</p>
                </div>
              </div>
              <button
                onClick={() => {
                  sessionStorage.setItem("qltg_alert_dismissed", "1");
                  setShowAlertPopup(false);
                }}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 max-h-80 overflow-y-auto">
              {absenceAlerts.map((al, i) => (
                <div key={i} className="p-3 rounded-xl bg-red-100/80 border-2 border-red-400">
                  <div className="text-xs font-extrabold text-red-800 uppercase">
                    Cảnh báo vượt tỷ lệ vắng cho phép
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">{al.scope}</div>
                  <div className="text-xs text-red-800 mt-1">
                    Bạn đã vắng <strong>{al.absentCount}/{al.totalCount} ca ({al.absencePct}%)</strong> — vượt mức quy định{" "}
                    <strong>{al.thresholdPct}%</strong> của Phòng Giáo vụ.
                  </div>
                </div>
              ))}

              {overdueTasks.map((t) => (
                <div key={t.id} className="p-3 rounded-xl bg-red-50 border border-red-200">
                  <div className="text-xs font-bold text-red-700 uppercase">Nhiệm vụ quá hạn</div>
                  <div className="text-sm font-semibold text-slate-900 mt-0.5">{t.title}</div>
                  <div className="text-xs text-slate-600 mt-1">
                    {t.class ? `Lớp: ${t.class.classCode} • ` : ""}
                    Hạn chót: {new Date(t.dueAt).toLocaleString("vi-VN")}
                  </div>
                </div>
              ))}

              {unreadWarnings.map((w) => (
                <div key={w.id} className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-xs font-bold text-amber-800">{w.title}</div>
                  <div className="text-sm text-slate-700 mt-1">{w.message}</div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Từ: {w.issuedBy?.fullName} • {new Date(w.createdAt).toLocaleString("vi-VN")}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <Link
                href="/tasks"
                onClick={() => setShowAlertPopup(false)}
                className="px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700"
              >
                Đi tới Nhiệm vụ
              </Link>
              <button
                onClick={handleMarkAllRead}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-medium hover:bg-slate-200"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Đổi mật khẩu */}
      {showPwModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg text-slate-900">
                {user.mustChangePassword ? "Đổi mật khẩu lần đầu" : "Đổi mật khẩu"}
              </h3>
              {!user.mustChangePassword && (
                <button onClick={() => setShowPwModal(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
            {user.mustChangePassword && (
              <p className="text-xs text-amber-700 bg-amber-50 p-3 rounded-xl mb-4">
                Tài khoản của bạn đang dùng mật khẩu tạm. Vui lòng đặt mật khẩu mới để tiếp tục sử dụng.
              </p>
            )}
            <form onSubmit={handleChangePassword} className="space-y-3">
              {!user.mustChangePassword && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mật khẩu hiện tại</label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mật khẩu mới (tối thiểu 6 ký tự)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              {pwErr && <div className="text-xs text-red-600">{pwErr}</div>}
              {pwMsg && <div className="text-xs text-emerald-600 font-medium">{pwMsg}</div>}
              <button
                type="submit"
                className="w-full py-2.5 bg-orange-600 text-white rounded-xl font-semibold text-sm hover:bg-orange-700"
              >
                Lưu mật khẩu mới
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
