"use client";

import { useEffect, useState, useCallback } from "react";
import AppShell, { AuthUser } from "@/components/AppShell";
import { Plus, KeyRound, Shield, CalendarOff, Trash2, FileSpreadsheet, Megaphone, CalendarRange, X } from "lucide-react";

interface StaffUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: "ADMIN" | "ACADEMIC_AFFAIRS" | "MANAGEMENT_TEAM" | "TA";
  isActive: boolean;
  university: string | null;
  major: string | null;
  classAssignments: Array<{ class: { id: string; classCode: string } }>;
  managerScopes: Array<{
    campus?: { id: string; name: string; code: string } | null;
    grade: number | null;
    class?: { id: string; classCode: string } | null;
  }>;
  _count: { assignedTasks: number; receivedWarnings: number };
}

interface TeacherItem {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  _count: { classTeachers: number };
}

interface HolidayItem {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  note: string | null;
  campus?: { name: string } | null;
}

interface TermItem {
  id: string;
  name: string;
  week1StartDate: string;
  totalWeeks: number;
  isCurrent: boolean;
}

interface AnnouncementItem {
  id: string;
  title: string;
  content: string;
  priority: string;
  createdAt: string;
  readCount: number;
  totalTAs: number;
  createdBy?: { fullName: string };
}

const ROLE_LABEL: Record<string, string> = {
  ADMIN: "Admin",
  ACADEMIC_AFFAIRS: "Phòng Giáo vụ",
  MANAGEMENT_TEAM: "Tổ Quản lý",
  TA: "Trợ giảng",
};

function StaffContent({ user }: { user: AuthUser }) {
  const isAdminOrAcademic = user.role === "ADMIN" || user.role === "ACADEMIC_AFFAIRS";
  const [tab, setTab] = useState<"users" | "teachers" | "holidays" | "terms" | "announcements">("users");
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [teachers, setTeachers] = useState<TeacherItem[]>([]);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [terms, setTerms] = useState<TermItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [campuses, setCampuses] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [toast, setToast] = useState("");

  const [termForm, setTermForm] = useState({
    name: "Học kỳ 1 (2027)",
    week1StartDate: "2027-01-02",
    totalWeeks: 20,
  });

  const [annForm, setAnnForm] = useState({
    title: "",
    content: "",
    priority: "IMPORTANT",
    sendEmail: false,
  });

  // Modal tạo nhân sự
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [userForm, setUserForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    role: "TA",
    university: "",
    major: "",
  });

  // Modal phân phạm vi Tổ quản lý
  const [scopeUser, setScopeUser] = useState<StaffUser | null>(null);
  const [selectedCampusIds, setSelectedCampusIds] = useState<string[]>([]);

  // Form lịch nghỉ lễ
  const [holidayForm, setHolidayForm] = useState({
    title: "",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    campusId: "",
    note: "",
  });

  const notify = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 4000);
  };

  const loadAll = useCallback(async () => {
    const [uRes, mRes, hRes, tRes, aRes] = await Promise.all([
      fetch("/api/users"),
      fetch("/api/meta"),
      fetch("/api/holidays"),
      fetch("/api/terms"),
      fetch("/api/announcements"),
    ]);
    const uData = await uRes.json();
    const mData = await mRes.json();
    const hData = await hRes.json();
    const tData = await tRes.json();
    const aData = await aRes.json();
    setUsers(uData.users || []);
    setTeachers(mData.teachers || []);
    setCampuses(mData.campuses || []);
    setHolidays(hData.holidays || []);
    setTerms(tData.terms || []);
    setAnnouncements(aData.announcements || []);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(userForm),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || "Lỗi tạo tài khoản");
      return;
    }
    setShowCreateUser(false);
    setUserForm({ fullName: "", email: "", phone: "", role: "TA", university: "", major: "" });
    alert(`Tạo tài khoản thành công!\nEmail: ${data.user.email}\nMật khẩu tạm: ${data.tempPassword}`);
    loadAll();
  }

  async function handleResetPw(id: string, email: string) {
    if (!confirm(`Cấp lại mật khẩu tạm mới cho ${email}?`)) return;
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "reset_password" }),
    });
    const data = await res.json();
    if (res.ok) {
      alert(`Mật khẩu tạm mới của ${email}:\n${data.tempPassword}\n(Đã gửi qua Email/EmailLog)`);
    }
  }

  async function handleSaveScopes() {
    if (!scopeUser) return;
    const scopes = selectedCampusIds.map((campusId) => ({ campusId }));
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: scopeUser.id, action: "update_scopes", scopes }),
    });
    if (res.ok) {
      setScopeUser(null);
      notify("Đã cập nhật phạm vi cơ sở cho Tổ Quản lý!");
      loadAll();
    }
  }

  async function handleCreateHoliday(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/holidays", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(holidayForm),
    });
    if (res.ok) {
      setHolidayForm({
        title: "",
        startDate: new Date().toISOString().slice(0, 10),
        endDate: new Date().toISOString().slice(0, 10),
        campusId: "",
        note: "",
      });
      notify("Đã thêm lịch nghỉ lễ!");
      loadAll();
    }
  }

  async function handleDeleteHoliday(id: string) {
    await fetch(`/api/holidays?id=${id}`, { method: "DELETE" });
    loadAll();
  }

  async function handleCreateTerm(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/terms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...termForm, isCurrent: true }),
    });
    if (res.ok) {
      notify("Đã lưu cấu hình Học kỳ & Tuần 1! Hệ thống điểm danh sẽ tự chọn đúng tuần.");
      loadAll();
    }
  }

  async function handleSetCurrentTerm(id: string) {
    const res = await fetch("/api/terms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isCurrent: true }),
    });
    if (res.ok) {
      notify("Đã chuyển học kỳ hiện tại!");
      loadAll();
    }
  }

  async function handleSendAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(annForm),
    });
    if (res.ok) {
      setAnnForm({ title: "", content: "", priority: "IMPORTANT", sendEmail: false });
      notify("Đã phát thông báo tới toàn bộ Trợ giảng! Khi đăng nhập TG sẽ thấy ngay.");
      loadAll();
    }
  }

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium">
          {toast}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Nhân sự, Giáo viên & Lịch nghỉ</h1>
          <p className="text-sm text-slate-500">
            Quản lý tài khoản 4 cấp, phân phạm vi cơ sở cho Tổ Quản lý và lịch nghỉ trung tâm
          </p>
        </div>
        {isAdminOrAcademic && tab === "users" && (
          <div className="flex flex-wrap gap-2">
            <a
              href="/api/export?report=ta_credentials"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
            >
              <FileSpreadsheet className="w-4 h-4" /> Tải Excel TK & MK tạm TG
            </a>
            <button
              onClick={() => setShowCreateUser(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700"
            >
              <Plus className="w-4 h-4" /> Tạo tài khoản
            </button>
          </div>
        )}
      </div>

      <div className="flex gap-2 flex-wrap">
        <button
          onClick={() => setTab("users")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold ${
            tab === "users" ? "bg-orange-600 text-white" : "bg-white border border-slate-200 text-slate-700"
          }`}
        >
          Nhân sự & Trợ giảng ({users.length})
        </button>
        <button
          onClick={() => setTab("teachers")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold ${
            tab === "teachers" ? "bg-orange-600 text-white" : "bg-white border border-slate-200 text-slate-700"
          }`}
        >
          Giáo viên đứng lớp ({teachers.length})
        </button>
        <button
          onClick={() => setTab("holidays")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold ${
            tab === "holidays" ? "bg-orange-600 text-white" : "bg-white border border-slate-200 text-slate-700"
          }`}
        >
          Lịch nghỉ lễ ({holidays.length})
        </button>
        {isAdminOrAcademic && (
          <>
            <button
              onClick={() => setTab("terms")}
              className={`px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 ${
                tab === "terms" ? "bg-orange-600 text-white" : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              <CalendarRange className="w-4 h-4" /> Học kỳ & Tuần học
            </button>
            <button
              onClick={() => setTab("announcements")}
              className={`px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 ${
                tab === "announcements" ? "bg-orange-600 text-white" : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              <Megaphone className="w-4 h-4" /> Thông báo toàn TG ({announcements.length})
            </button>
          </>
        )}
      </div>

      {/* TAB 1: NHÂN SỰ */}
      {tab === "users" && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Họ tên / Email</th>
                  <th className="px-4 py-3">Vai trò</th>
                  <th className="px-4 py-3">SĐT / Trường ĐH</th>
                  <th className="px-4 py-3">Phạm vi / Lớp phụ trách</th>
                  <th className="px-4 py-3">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{u.fullName}</div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800">
                        {ROLE_LABEL[u.role]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div className="font-mono">{u.phone || "-"}</div>
                      {u.university && <div className="text-slate-500">{u.university}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {u.role === "TA" ? (
                        <div className="flex flex-wrap gap-1">
                          {u.classAssignments.map((ca) => (
                            <span key={ca.class.id} className="px-2 py-0.5 rounded bg-orange-50 text-orange-700 font-medium">
                              {ca.class.classCode}
                            </span>
                          ))}
                          {u.classAssignments.length === 0 && <span className="text-slate-400">Chưa gán lớp</span>}
                        </div>
                      ) : u.role === "MANAGEMENT_TEAM" ? (
                        <div className="flex flex-wrap gap-1">
                          {u.managerScopes.map((sc, i) => (
                            <span key={i} className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-medium">
                              {sc.campus?.name || ""}
                              {sc.grade ? ` (K${sc.grade})` : ""}
                              {sc.class ? sc.class.classCode : ""}
                            </span>
                          ))}
                          {u.managerScopes.length === 0 && <span className="text-amber-600">Chưa phân cơ sở</span>}
                        </div>
                      ) : (
                        <span className="text-slate-500">Toàn trung tâm</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {isAdminOrAcademic && (
                        <div className="flex items-center gap-1.5">
                          {u.role === "MANAGEMENT_TEAM" && (
                            <button
                              onClick={() => {
                                setScopeUser(u);
                                setSelectedCampusIds(
                                  u.managerScopes.map((s) => s.campus?.id).filter(Boolean) as string[]
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100"
                            >
                              <Shield className="w-3.5 h-3.5" /> Phân cơ sở
                            </button>
                          )}
                          <button
                            onClick={() => handleResetPw(u.id, u.email)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
                          >
                            <KeyRound className="w-3.5 h-3.5" /> Cấp lại MK
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: GIÁO VIÊN ĐỨNG LỚP */}
      {tab === "teachers" && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Họ tên Giáo viên</th>
                <th className="px-4 py-3">SĐT</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Số lớp đang dạy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {teachers.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{t.fullName}</td>
                  <td className="px-4 py-3 font-mono text-xs">{t.phone || "-"}</td>
                  <td className="px-4 py-3 text-xs">{t.email || "-"}</td>
                  <td className="px-4 py-3 font-semibold text-orange-600">{t._count.classTeachers} lớp</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: LỊCH NGHỈ LỄ */}
      {tab === "holidays" && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateHoliday}
            className="bg-white rounded-2xl p-4 border border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-2.5"
          >
            <input
              required
              value={holidayForm.title}
              onChange={(e) => setHolidayForm({ ...holidayForm, title: e.target.value })}
              placeholder="Tên kỳ nghỉ (VD: Nghỉ lễ 30/4 - 1/5)"
              className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
            <input
              type="date"
              required
              value={holidayForm.startDate}
              onChange={(e) => setHolidayForm({ ...holidayForm, startDate: e.target.value })}
              className="px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
            <select
              value={holidayForm.campusId}
              onChange={(e) => setHolidayForm({ ...holidayForm, campusId: e.target.value })}
              className="px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
            >
              <option value="">Toàn trung tâm</option>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  Riêng {c.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700"
            >
              + Thêm lịch nghỉ
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
            {holidays.map((h) => (
              <div key={h.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CalendarOff className="w-5 h-5 text-red-500" />
                  <div>
                    <div className="font-bold text-slate-900">{h.title}</div>
                    <div className="text-xs text-slate-500">
                      {new Date(h.startDate).toLocaleDateString("vi-VN")} —{" "}
                      {new Date(h.endDate).toLocaleDateString("vi-VN")} •{" "}
                      {h.campus ? `Cơ sở ${h.campus.name}` : "Áp dụng toàn trung tâm"}
                    </div>
                  </div>
                </div>
                {isAdminOrAcademic && (
                  <button
                    onClick={() => handleDeleteHoliday(h.id)}
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {holidays.length === 0 && (
              <div className="p-6 text-center text-sm text-slate-500">Chưa có lịch nghỉ lễ nào.</div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: CÀI ĐẶT HỌC KỲ & TUẦN 1 */}
      {tab === "terms" && isAdminOrAcademic && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateTerm}
            className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 space-y-3"
          >
            <h3 className="font-bold text-slate-900">Cài đặt Học kỳ & Ngày bắt đầu Tuần 1</h3>
            <p className="text-xs text-slate-500">
              Hệ thống sẽ dựa vào ngày bắt đầu Tuần 1 để tự động tính Tuần hiện tại và các buổi học (1/2/3 buổi/tuần) trên màn hình điểm danh của Trợ giảng.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                required
                value={termForm.name}
                onChange={(e) => setTermForm({ ...termForm, name: e.target.value })}
                placeholder="VD: Học kỳ 1 (2027)"
                className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
              <input
                type="date"
                required
                value={termForm.week1StartDate}
                onChange={(e) => setTermForm({ ...termForm, week1StartDate: e.target.value })}
                className="px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
              <input
                type="number"
                min={1}
                max={52}
                value={termForm.totalWeeks}
                onChange={(e) => setTermForm({ ...termForm, totalWeeks: Number(e.target.value) })}
                placeholder="Số tuần (VD: 20)"
                className="px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700"
            >
              Lưu & Áp dụng làm Học kỳ hiện tại
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
            {terms.map((t) => (
              <div key={t.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{t.name}</span>
                    {t.isCurrent && (
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        ĐANG ÁP DỤNG
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Tuần 1 bắt đầu từ: <strong>{new Date(t.week1StartDate).toLocaleDateString("vi-VN")}</strong> •{" "}
                    Tổng {t.totalWeeks} tuần
                  </div>
                </div>
                {!t.isCurrent && (
                  <button
                    onClick={() => handleSetCurrentTerm(t.id)}
                    className="px-3 py-1.5 rounded-xl bg-orange-50 text-orange-700 text-xs font-semibold hover:bg-orange-100"
                  >
                    Chọn áp dụng
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: THÔNG BÁO TOÀN BỘ TRỢ GIẢNG */}
      {tab === "announcements" && isAdminOrAcademic && (
        <div className="space-y-4">
          <form
            onSubmit={handleSendAnnouncement}
            className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 space-y-3"
          >
            <h3 className="font-bold text-slate-900">Gửi thông báo tới toàn bộ Trợ giảng</h3>
            <p className="text-xs text-slate-500">
              Khi Trợ giảng đăng nhập, thông báo sẽ hiện ngay giữa màn hình và yêu cầu bấm &quot;Đã đọc &amp; Xác nhận&quot;.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                required
                value={annForm.title}
                onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                placeholder="Tiêu đề thông báo..."
                className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
              <select
                value={annForm.priority}
                onChange={(e) => setAnnForm({ ...annForm, priority: e.target.value })}
                className="px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
              >
                <option value="NORMAL">Thông báo thường</option>
                <option value="IMPORTANT">Quan trọng</option>
                <option value="URGENT">Khẩn cấp</option>
              </select>
            </div>
            <textarea
              required
              rows={3}
              value={annForm.content}
              onChange={(e) => setAnnForm({ ...annForm, content: e.target.value })}
              placeholder="Nội dung thông báo gửi toàn bộ Trợ giảng..."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={annForm.sendEmail}
                  onChange={(e) => setAnnForm({ ...annForm, sendEmail: e.target.checked })}
                />
                Gửi kèm Email tới toàn bộ Trợ giảng
              </label>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700"
              >
                Phát thông báo ngay
              </button>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
            {announcements.map((a) => (
              <div key={a.id} className="p-4 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-slate-900">{a.title}</div>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-orange-50 text-orange-700">
                    Đã đọc: {a.readCount} / {a.totalTAs} TG
                  </span>
                </div>
                <div className="text-sm text-slate-600 whitespace-pre-wrap">{a.content}</div>
                <div className="text-xs text-slate-400">
                  {new Date(a.createdAt).toLocaleString("vi-VN")} • {a.createdBy?.fullName}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal tạo tài khoản */}
      {showCreateUser && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg text-slate-900">Tạo tài khoản nhân sự mới</h3>
              <button onClick={() => setShowCreateUser(false)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="space-y-3">
              <input
                required
                value={userForm.fullName}
                onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                placeholder="Họ và tên"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
              <input
                required
                type="email"
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                placeholder="Email đăng nhập"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
              <input
                value={userForm.phone}
                onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
                placeholder="Số điện thoại"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
              <select
                value={userForm.role}
                onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
              >
                <option value="TA">Trợ giảng</option>
                <option value="MANAGEMENT_TEAM">Tổ Quản lý</option>
                <option value="ACADEMIC_AFFAIRS">Phòng Giáo vụ</option>
                {user.role === "ADMIN" && <option value="ADMIN">Admin</option>}
              </select>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-orange-600 text-white font-semibold text-sm hover:bg-orange-700"
              >
                Tạo & Sinh mật khẩu tự động
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal phân cơ sở cho Tổ Quản lý */}
      {scopeUser && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-lg text-slate-900">Phân cơ sở phụ trách</h3>
              <button onClick={() => setScopeUser(null)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Chọn các cơ sở mà <strong>{scopeUser.fullName}</strong> được quyền quản lý:
            </p>
            <div className="space-y-2 mb-5">
              {campuses.map((c) => {
                const checked = selectedCampusIds.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedCampusIds((prev) =>
                          e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                        )
                      }
                    />
                    <span className="text-sm font-medium text-slate-800">
                      {c.name} ({c.code})
                    </span>
                  </label>
                );
              })}
            </div>
            <button
              onClick={handleSaveScopes}
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700"
            >
              Lưu phân công
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StaffPage() {
  return <AppShell>{(user) => <StaffContent user={user} />}</AppShell>;
}
