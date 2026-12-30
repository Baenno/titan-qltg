"use client";

import { useEffect, useState, useCallback } from "react";
import AppShell, { AuthUser } from "@/components/AppShell";
import {
  Plus,
  Bell,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Mail,
  X,
  FileSpreadsheet,
} from "lucide-react";

interface TaskItem {
  id: string;
  title: string;
  description: string | null;
  dueAt: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: "PENDING" | "IN_PROGRESS" | "DONE" | "OVERDUE";
  remindedCount: number;
  completionNote: string | null;
  assignee: { id: string; fullName: string; email: string };
  creator: { fullName: string };
  class?: { id: string; classCode: string } | null;
}

interface WarningItem {
  id: string;
  level: string;
  title: string;
  message: string;
  emailSent: boolean;
  isRead: boolean;
  createdAt: string;
  targetUser: { fullName: string; email: string };
  issuedBy: { fullName: string };
}

interface EmailLogItem {
  id: string;
  toEmail: string;
  subject: string;
  body: string;
  status: string;
  createdAt: string;
}

function TasksContent({ user }: { user: AuthUser }) {
  const isManager = user.role !== "TA";
  const [tab, setTab] = useState<"tasks" | "warnings" | "emails">("tasks");
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [warnings, setWarnings] = useState<WarningItem[]>([]);
  const [emails, setEmails] = useState<EmailLogItem[]>([]);
  const [tas, setTas] = useState<Array<{ id: string; fullName: string; email: string }>>([]);
  const [campuses, setCampuses] = useState<Array<{ id: string; name: string }>>([]);
  const [classes, setClasses] = useState<Array<{ id: string; classCode: string }>>([]);

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    targetType: "SINGLE", // SINGLE | ALL_TA | CAMPUS | GRADE | CAMPUS_GRADE
    taskCategory: "GENERAL", // GENERAL | PARENT_CALL
    assigneeId: "",
    campusId: "",
    grade: "",
    classId: "",
    dueAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16),
    priority: "MEDIUM",
  });
  const [toast, setToast] = useState("");

  const notify = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 3000);
  };

  const loadAll = useCallback(async () => {
    const [tRes, wRes] = await Promise.all([fetch("/api/tasks"), fetch("/api/warnings")]);
    const tData = await tRes.json();
    const wData = await wRes.json();
    setTasks(tData.tasks || []);
    setWarnings(wData.warnings || []);

    if (isManager) {
      const [eRes, mRes, cRes] = await Promise.all([
        fetch("/api/emails"),
        fetch("/api/meta"),
        fetch("/api/classes?pageSize=100"),
      ]);
      const eData = await eRes.json();
      const mData = await mRes.json();
      const cData = await cRes.json();
      setEmails(eData.logs || []);
      setTas(mData.tas || []);
      setCampuses(mData.campuses || []);
      setClasses(cData.classes || []);
    }
  }, [isManager]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (res.ok) {
      setShowCreate(false);
      setForm({
        title: "",
        description: "",
        targetType: "SINGLE",
        taskCategory: "GENERAL",
        assigneeId: "",
        campusId: "",
        grade: "",
        classId: "",
        dueAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16),
        priority: "MEDIUM",
      });
      notify(`Đã giao nhiệm vụ thành công cho ${data.assignedCount || 1} Trợ giảng!`);
      loadAll();
    } else {
      alert(data.error || "Không thể giao nhiệm vụ");
    }
  }

  async function handleUpdateStatus(id: string, status: string) {
    const completionNote =
      status === "DONE" ? prompt("Ghi chú báo cáo hoàn thành (có thể để trống):") || "" : undefined;
    const res = await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status, completionNote }),
    });
    if (res.ok) {
      notify("Đã cập nhật tiến độ nhiệm vụ!");
      loadAll();
    }
  }

  async function handleRemindOrWarn(id: string, action: "remind" | "warn") {
    const message = prompt(
      action === "warn"
        ? "Nhập lời cảnh báo trễ hạn (để trống sẽ dùng mẫu tự động):"
        : "Nhập lời nhắc nhở (để trống sẽ dùng mẫu tự động):"
    );
    if (message === null) return;
    const res = await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action, message }),
    });
    if (res.ok) {
      notify(
        action === "warn"
          ? "Đã gửi Cảnh báo trễ hạn lên Web & Email!"
          : "Đã gửi Nhắc nhở lên Web & Email!"
      );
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
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Nhiệm vụ & Cảnh báo Trợ giảng</h1>
          <p className="text-sm text-slate-500">
            Theo dõi tiến độ, tự động báo trễ hạn trên Web và gửi Email
          </p>
        </div>
        {isManager && (
          <div className="flex gap-2">
            <a
              href="/api/export?report=tasks"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Xuất Excel
            </a>
            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700"
            >
              <Plus className="w-4 h-4" /> Giao nhiệm vụ
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setTab("tasks")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold ${
            tab === "tasks" ? "bg-orange-600 text-white" : "bg-white text-slate-700 border border-slate-200"
          }`}
        >
          Nhiệm vụ ({tasks.length})
        </button>
        <button
          onClick={() => setTab("warnings")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold ${
            tab === "warnings" ? "bg-red-600 text-white" : "bg-white text-slate-700 border border-slate-200"
          }`}
        >
          Cảnh báo & Nhắc nhở ({warnings.length})
        </button>
        {isManager && (
          <button
            onClick={() => setTab("emails")}
            className={`px-4 py-2 rounded-xl text-sm font-semibold ${
              tab === "emails" ? "bg-slate-800 text-white" : "bg-white text-slate-700 border border-slate-200"
            }`}
          >
            Hộp thư Email đã gửi ({emails.length})
          </button>
        )}
      </div>

      {/* TAB 1: DANH SÁCH NHIỆM VỤ */}
      {tab === "tasks" && (
        <div className="space-y-3">
          {tasks.map((t) => (
            <div
              key={t.id}
              className={`bg-white rounded-2xl p-4 border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                t.status === "OVERDUE" ? "border-red-300 bg-red-50/30" : "border-slate-200"
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                      t.status === "DONE"
                        ? "bg-emerald-100 text-emerald-800"
                        : t.status === "OVERDUE"
                        ? "bg-red-600 text-white"
                        : t.status === "IN_PROGRESS"
                        ? "bg-blue-100 text-orange-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {t.status === "DONE"
                      ? "HOÀN THÀNH"
                      : t.status === "OVERDUE"
                      ? "TRỄ HẠN"
                      : t.status === "IN_PROGRESS"
                      ? "ĐANG LÀM"
                      : "CHỜ XỬ LÝ"}
                  </span>
                  {t.class && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      Lớp {t.class.classCode}
                    </span>
                  )}
                  {t.remindedCount > 0 && (
                    <span className="text-xs text-red-600 font-medium">
                      • Đã nhắc {t.remindedCount} lần
                    </span>
                  )}
                </div>
                <div className="font-bold text-slate-900">{t.title}</div>
                {t.description && <div className="text-xs text-slate-600">{t.description}</div>}
                <div className="text-xs text-slate-500 flex items-center gap-3 flex-wrap pt-1">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> Hạn: {new Date(t.dueAt).toLocaleString("vi-VN")}
                  </span>
                  <span>TG: <strong>{t.assignee.fullName}</strong></span>
                  <span>Giao bởi: {t.creator.fullName}</span>
                </div>
                {t.completionNote && (
                  <div className="text-xs text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg inline-block mt-1">
                    Báo cáo: {t.completionNote}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                {t.status !== "DONE" && (
                  <>
                    <button
                      onClick={() => handleUpdateStatus(t.id, "DONE")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Hoàn thành
                    </button>
                    {isManager && (
                      <>
                        <button
                          onClick={() => handleRemindOrWarn(t.id, "remind")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-100 text-amber-800 text-xs font-semibold hover:bg-amber-200"
                        >
                          <Bell className="w-3.5 h-3.5" /> Nhắc nhở
                        </button>
                        <button
                          onClick={() => handleRemindOrWarn(t.id, "warn")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" /> Cảnh báo
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
          {tasks.length === 0 && (
            <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-slate-200">
              Chưa có nhiệm vụ nào.
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LỊCH SỬ CẢNH BÁO */}
      {tab === "warnings" && (
        <div className="space-y-2.5">
          {warnings.map((w) => (
            <div key={w.id} className="bg-white rounded-2xl p-4 border border-slate-200">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                    w.level === "REMINDER"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {w.level === "REMINDER" ? "NHẮC NHỞ" : "CẢNH BÁO"}
                </span>
                <span className="text-xs text-slate-400">
                  {new Date(w.createdAt).toLocaleString("vi-VN")}
                </span>
              </div>
              <div className="font-bold text-slate-900 mt-1.5">{w.title}</div>
              <div className="text-sm text-slate-600 mt-1">{w.message}</div>
              <div className="text-xs text-slate-500 mt-2 flex items-center gap-3">
                <span>Người nhận: <strong>{w.targetUser.fullName}</strong> ({w.targetUser.email})</span>
                <span>• Gửi bởi: {w.issuedBy.fullName}</span>
                {w.emailSent && (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <Mail className="w-3 h-3" /> Đã gửi email
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: HỘP THƯ EMAIL LOG */}
      {tab === "emails" && isManager && (
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {emails.map((em) => (
            <div key={em.id} className="p-4 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-sm text-slate-900">{em.subject}</div>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                    em.status === "SENT"
                      ? "bg-emerald-100 text-emerald-800"
                      : em.status === "SIMULATED"
                      ? "bg-blue-100 text-orange-800"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {em.status === "SIMULATED" ? "MÔ PHỎNG LOCAL" : em.status}
                </span>
              </div>
              <div className="text-xs text-slate-500">
                Tới: <strong>{em.toEmail}</strong> • {new Date(em.createdAt).toLocaleString("vi-VN")}
              </div>
              <pre className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl whitespace-pre-wrap font-sans mt-1.5">
                {em.body}
              </pre>
            </div>
          ))}
        </div>
      )}

      {/* Modal Giao nhiệm vụ */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg text-slate-900">Giao nhiệm vụ mới cho Trợ giảng</h3>
              <button onClick={() => setShowCreate(false)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateTask} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tiêu đề nhiệm vụ</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="VD: Nhập điểm kiểm tra giữa kỳ lớp T10A1"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Loại nhiệm vụ</label>
                  <select
                    value={form.taskCategory}
                    onChange={(e) => setForm({ ...form, taskCategory: e.target.value })}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-xl text-xs bg-white font-semibold"
                  >
                    <option value="GENERAL">Nhiệm vụ chung</option>
                    <option value="PARENT_CALL">Gọi Phụ huynh hàng tháng</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Đối tượng nhận</label>
                  <select
                    value={form.targetType}
                    onChange={(e) => setForm({ ...form, targetType: e.target.value })}
                    className="w-full px-2.5 py-2 border border-orange-300 rounded-xl text-xs bg-white font-semibold"
                  >
                    <option value="SINGLE">1 Trợ giảng cụ thể</option>
                    <option value="ALL_TA">Toàn bộ Trợ giảng</option>
                    <option value="CAMPUS">Theo Chi nhánh</option>
                    <option value="GRADE">Theo Khối lớp</option>
                    <option value="CAMPUS_GRADE">Chi nhánh + Khối lớp</option>
                  </select>
                </div>
              </div>

              {form.targetType === "SINGLE" && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Trợ giảng nhận việc</label>
                    <select
                      required
                      value={form.assigneeId}
                      onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                    >
                      <option value="">-- Chọn trợ giảng --</option>
                      {tas.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.fullName} ({t.email})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Gắn với lớp (tùy chọn)</label>
                    <select
                      value={form.classId}
                      onChange={(e) => setForm({ ...form, classId: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                    >
                      <option value="">-- Việc chung không gắn lớp --</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.classCode}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {(form.targetType === "CAMPUS" || form.targetType === "CAMPUS_GRADE") && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Chọn Chi nhánh</label>
                  <select
                    required
                    value={form.campusId}
                    onChange={(e) => setForm({ ...form, campusId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                  >
                    <option value="">-- Chọn chi nhánh --</option>
                    {campuses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(form.targetType === "GRADE" || form.targetType === "CAMPUS_GRADE") && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Chọn Khối lớp</label>
                  <select
                    required
                    value={form.grade}
                    onChange={(e) => setForm({ ...form, grade: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                  >
                    <option value="">-- Chọn khối (1–12) --</option>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                      <option key={g} value={g}>
                        Khối {g}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Hạn chót</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.dueAt}
                    onChange={(e) => setForm({ ...form, dueAt: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mức độ</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                  >
                    <option value="LOW">Thấp</option>
                    <option value="MEDIUM">Trung bình</option>
                    <option value="HIGH">Khẩn cấp</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mô tả chi tiết</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-orange-600 text-white font-semibold text-sm hover:bg-orange-700"
              >
                Giao việc & Gửi Email
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TasksPage() {
  return <AppShell>{(user) => <TasksContent user={user} />}</AppShell>;
}
