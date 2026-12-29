"use client";

import { useEffect, useState, useCallback } from "react";
import AppShell, { AuthUser } from "@/components/AppShell";
import {
  UsersRound,
  Plus,
  CheckCircle2,
  Clock,
  KeyRound,
  FileSpreadsheet,
  MapPin,
  Save,
  CalendarClock,
  X,
} from "lucide-react";

interface Campus {
  id: string;
  name: string;
  code: string;
}

interface MeetingAttendance {
  id: string;
  userId: string;
  campusId: string | null;
  status: "PRESENT" | "LATE" | "ABSENT_EXCUSED" | "ABSENT_UNEXCUSED";
  lateMinutes: number | null;
  note: string | null;
  checkedInAt: string | null;
  user: { id: string; fullName: string; email: string; phone: string | null };
  campus?: { id: string; name: string } | null;
}

interface MeetingItem {
  id: string;
  title: string;
  meetingDate: string;
  startTime: string;
  endTime: string;
  pinCode?: string;
  isRecurring: boolean;
  recurrenceWeeks: number;
  notes: string | null;
  campus?: Campus | null;
  attendances: MeetingAttendance[];
  myAttendance?: MeetingAttendance | null;
}

interface ReportRow {
  ta: { id: string; fullName: string; email: string; phone: string | null };
  totalMeetings: number;
  present: number;
  late: number;
  absentExcused: number;
  absentUnexcused: number;
  rate: number;
  history: Array<{
    meetingId: string;
    title: string;
    date: string;
    status: string;
    campusName: string;
    lateMinutes: number | null;
  }>;
}

function MeetingsContent({ user }: { user: AuthUser }) {
  const isManager = user.role !== "TA";
  const isAdminOrAcademic = user.role === "ADMIN" || user.role === "ACADEMIC_AFFAIRS";
  const [tab, setTab] = useState<"meetings" | "report">("meetings");
  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [tas, setTas] = useState<Array<{ id: string; fullName: string; email: string; phone: string | null }>>([]);
  const [report, setReport] = useState<ReportRow[]>([]);
  const [selectedMeetingId, setSelectedMeetingId] = useState("");
  const [toast, setToast] = useState("");
  const [err, setErr] = useState("");

  // State tự điểm danh cho TG
  const [checkinMeetingId, setCheckinMeetingId] = useState("");
  const [checkinCampusId, setCheckinCampusId] = useState("");
  const [checkinPin, setCheckinPin] = useState("");

  // State tạo kỳ họp (lặp cách 2 tuần)
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    title: "Họp Trợ giảng định kỳ",
    meetingDate: new Date().toISOString().slice(0, 10),
    startTime: "09:00",
    endTime: "10:30",
    campusId: "",
    isRecurring: true,
    recurrenceWeeks: 2,
    occurrences: 6,
    notes: "",
  });

  // State dời ngày họp (Admin / Giáo vụ)
  const [rescheduleTarget, setRescheduleTarget] = useState<MeetingItem | null>(null);
  const [rescheduleForm, setRescheduleForm] = useState({
    newDate: "",
    startTime: "",
    endTime: "",
    shiftSubsequent: false,
  });

  // Draft điểm danh tay cho Quản lý
  const [markDraft, setMarkDraft] = useState<
    Record<string, { status: MeetingAttendance["status"]; campusId: string; lateMinutes: number | null; note: string }>
  >({});

  const notify = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 3200);
  };

  const loadData = useCallback(async () => {
    const res = await fetch(`/api/meetings?mode=${isManager ? "report" : "list"}`);
    const data = await res.json();
    setMeetings(data.meetings || []);
    setCampuses(data.campuses || []);
    setTas(data.tas || []);
    setReport(data.report || []);
    if (data.meetings?.length > 0 && !selectedMeetingId) {
      setSelectedMeetingId(data.meetings[0].id);
    }
    if (data.campuses?.length > 0 && !checkinCampusId) {
      setCheckinCampusId(data.campuses[0].id);
    }
  }, [isManager, selectedMeetingId, checkinCampusId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Đồng bộ draft điểm danh khi chọn kỳ họp (Quản lý)
  useEffect(() => {
    if (!isManager || !selectedMeetingId) return;
    const m = meetings.find((x) => x.id === selectedMeetingId);
    if (!m) return;
    const draft: typeof markDraft = {};
    for (const ta of tas) {
      const rec = m.attendances.find((a) => a.userId === ta.id);
      draft[ta.id] = {
        status: rec?.status || "PRESENT",
        campusId: rec?.campusId || m.campus?.id || campuses[0]?.id || "",
        lateMinutes: rec?.lateMinutes ?? null,
        note: rec?.note || "",
      };
    }
    setMarkDraft(draft);
  }, [isManager, selectedMeetingId, meetings, tas, campuses]);

  async function handleCreateMeeting(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/meetings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (res.ok) {
      setShowCreate(false);
      notify(`Đã tạo thành công ${data.count} kỳ họp định kỳ!`);
      loadData();
    }
  }

  async function handleSelfCheckin(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const res = await fetch("/api/meetings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "self_checkin",
        meetingId: checkinMeetingId,
        campusId: checkinCampusId,
        pinCode: checkinPin,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Điểm danh thất bại");
      return;
    }
    setCheckinMeetingId("");
    setCheckinPin("");
    notify("Điểm danh họp thành công!");
    loadData();
  }

  async function handleReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget) return;
    const res = await fetch("/api/meetings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reschedule",
        meetingId: rescheduleTarget.id,
        ...rescheduleForm,
      }),
    });
    if (res.ok) {
      setRescheduleTarget(null);
      notify("Đã điều chỉnh ngày họp thành công!");
      loadData();
    }
  }

  async function handleSaveManagerMark() {
    if (!selectedMeetingId) return;
    const items = tas.map((ta) => ({
      userId: ta.id,
      ...markDraft[ta.id],
    }));
    const res = await fetch("/api/meetings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "manager_mark",
        meetingId: selectedMeetingId,
        items,
      }),
    });
    if (res.ok) {
      notify(`Đã lưu điểm danh họp cho ${items.length} trợ giảng!`);
      loadData();
    }
  }

  const selectedMeeting = meetings.find((m) => m.id === selectedMeetingId);

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium">
          {toast}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <UsersRound className="w-6 h-6 text-orange-600" />
            Lịch họp Trợ giảng (Định kỳ 2 tuần/lần)
          </h1>
          <p className="text-sm text-slate-500">
            Trợ giảng điểm danh họp linh hoạt tại bất kỳ cơ sở nào • Quản lý xem báo cáo tổng hợp
          </p>
        </div>

        {isManager && (
          <div className="flex gap-2">
            <a
              href="/api/export?report=meetings"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Xuất Excel
            </a>
            {isAdminOrAcademic && (
              <button
                onClick={() => setShowCreate(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700"
              >
                <Plus className="w-4 h-4" /> Tạo lịch họp 2 tuần/lần
              </button>
            )}
          </div>
        )}
      </div>

      {isManager && (
        <div className="flex gap-2">
          <button
            onClick={() => setTab("meetings")}
            className={`px-4 py-2 rounded-xl text-sm font-semibold ${
              tab === "meetings" ? "bg-orange-600 text-white" : "bg-white border border-slate-200 text-slate-700"
            }`}
          >
            Lịch họp & Điểm danh ({meetings.length})
          </button>
          <button
            onClick={() => setTab("report")}
            className={`px-4 py-2 rounded-xl text-sm font-semibold ${
              tab === "report" ? "bg-orange-600 text-white" : "bg-white border border-slate-200 text-slate-700"
            }`}
          >
            Báo cáo tình hình họp TG
          </button>
        </div>
      )}

      {/* ==================== GIAO DIỆN TRỢ GIẢNG: ĐIỂM DANH HỌP ==================== */}
      {!isManager && (
        <div className="space-y-3">
          {meetings.map((m) => {
            const mine = m.myAttendance;
            return (
              <div
                key={m.id}
                className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="font-bold text-slate-900">{m.title}</div>
                  <div className="text-xs text-slate-600 mt-1 flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-orange-500" />
                      {new Date(m.meetingDate).toLocaleDateString("vi-VN")} ({m.startTime} – {m.endTime})
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {m.campus ? m.campus.name : "Họp tại các cơ sở TITAN"}
                    </span>
                  </div>
                  {m.notes && <div className="text-xs text-slate-500 mt-1">{m.notes}</div>}
                </div>

                <div className="shrink-0">
                  {mine ? (
                    <div className="text-right">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-full ${
                          mine.status === "PRESENT"
                            ? "bg-emerald-100 text-emerald-800"
                            : mine.status === "LATE"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {mine.status === "PRESENT"
                          ? "Đã điểm danh (Có mặt)"
                          : mine.status === "LATE"
                          ? `Đi trễ ${mine.lateMinutes || ""}p`
                          : mine.status === "ABSENT_EXCUSED"
                          ? "Vắng có phép"
                          : "Vắng không phép"}
                      </span>
                      {mine.campus && (
                        <div className="text-[11px] text-slate-500 mt-1">
                          Tại cơ sở: <strong>{mine.campus.name}</strong>
                        </div>
                      )}
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setCheckinMeetingId(m.id);
                        setErr("");
                      }}
                      className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700"
                    >
                      Điểm danh họp ngay
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {meetings.length === 0 && (
            <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-slate-200">
              Chưa có kỳ họp nào được lên lịch.
            </div>
          )}
        </div>
      )}

      {/* ==================== GIAO DIỆN QUẢN LÝ: ĐIỂM DANH & MÃ PIN ==================== */}
      {isManager && tab === "meetings" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 h-fit">
            <h3 className="font-bold text-slate-900 text-sm">Danh sách các kỳ họp</h3>
            {meetings.map((m) => (
              <button
                key={m.id}
                onClick={() => setSelectedMeetingId(m.id)}
                className={`w-full text-left p-3 rounded-xl border transition ${
                  selectedMeetingId === m.id
                    ? "bg-orange-50 border-orange-400"
                    : "bg-slate-50 border-slate-200 hover:bg-orange-50/40"
                }`}
              >
                <div className="font-bold text-sm text-slate-900">{m.title}</div>
                <div className="text-xs text-slate-600 mt-0.5">
                  {new Date(m.meetingDate).toLocaleDateString("vi-VN")} • {m.startTime}–{m.endTime}
                </div>
                <div className="flex items-center justify-between mt-1.5 text-[11px]">
                  <span className="font-semibold text-orange-700">PIN: {m.pinCode}</span>
                  <span className="text-slate-500">{m.attendances.length} TG đã ghi nhận</span>
                </div>
              </button>
            ))}
            {meetings.length === 0 && (
              <div className="text-xs text-slate-500 py-4 text-center">
                Bấm &quot;Tạo lịch họp 2 tuần/lần&quot; để bắt đầu.
              </div>
            )}
          </div>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
            {selectedMeeting ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <h2 className="font-bold text-lg text-slate-900">{selectedMeeting.title}</h2>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {new Date(selectedMeeting.meetingDate).toLocaleDateString("vi-VN")} ({selectedMeeting.startTime} – {selectedMeeting.endTime})
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="px-3.5 py-2 rounded-xl bg-orange-50 border border-orange-200 flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-orange-600" />
                      <span className="text-xs text-orange-800">Mã PIN:</span>
                      <span className="font-mono font-extrabold text-lg text-orange-700 tracking-widest">
                        {selectedMeeting.pinCode}
                      </span>
                    </div>
                    {isAdminOrAcademic && (
                      <button
                        onClick={() => {
                          const nextWeek = new Date(
                            new Date(selectedMeeting.meetingDate).getTime() + 7 * 24 * 3600 * 1000
                          );
                          setRescheduleTarget(selectedMeeting);
                          setRescheduleForm({
                            newDate: nextWeek.toISOString().slice(0, 10),
                            startTime: selectedMeeting.startTime,
                            endTime: selectedMeeting.endTime,
                            shiftSubsequent: false,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-orange-300 bg-white text-orange-700 text-xs font-semibold hover:bg-orange-50"
                      >
                        <CalendarClock className="w-4 h-4" /> Dời ngày họp
                      </button>
                    )}
                    <button
                      onClick={handleSaveManagerMark}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700"
                    >
                      <Save className="w-4 h-4" /> Lưu điểm danh
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs text-slate-600 uppercase">
                      <tr>
                        <th className="px-3 py-2.5">Trợ giảng</th>
                        <th className="px-3 py-2.5">Cơ sở dự họp</th>
                        <th className="px-3 py-2.5">Trạng thái</th>
                        <th className="px-3 py-2.5">Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {tas.map((ta) => {
                        const d = markDraft[ta.id] || {
                          status: "PRESENT",
                          campusId: campuses[0]?.id || "",
                          lateMinutes: null,
                          note: "",
                        };
                        return (
                          <tr key={ta.id}>
                            <td className="px-3 py-2.5">
                              <div className="font-semibold text-slate-900">{ta.fullName}</div>
                              <div className="text-xs text-slate-500">{ta.phone || ta.email}</div>
                            </td>
                            <td className="px-3 py-2.5">
                              <select
                                value={d.campusId}
                                onChange={(e) =>
                                  setMarkDraft((prev) => ({
                                    ...prev,
                                    [ta.id]: { ...d, campusId: e.target.value },
                                  }))
                                }
                                className="px-2 py-1 border border-slate-300 rounded-lg text-xs bg-white"
                              >
                                {campuses.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2.5">
                              <select
                                value={d.status}
                                onChange={(e) =>
                                  setMarkDraft((prev) => ({
                                    ...prev,
                                    [ta.id]: {
                                      ...d,
                                      status: e.target.value as MeetingAttendance["status"],
                                    },
                                  }))
                                }
                                className="px-2 py-1 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
                              >
                                <option value="PRESENT">Có mặt</option>
                                <option value="LATE">Đi trễ</option>
                                <option value="ABSENT_EXCUSED">Vắng có phép</option>
                                <option value="ABSENT_UNEXCUSED">Vắng không phép</option>
                              </select>
                            </td>
                            <td className="px-3 py-2.5">
                              <input
                                value={d.note}
                                onChange={(e) =>
                                  setMarkDraft((prev) => ({
                                    ...prev,
                                    [ta.id]: { ...d, note: e.target.value },
                                  }))
                                }
                                placeholder="Ghi chú..."
                                className="w-full px-2 py-1 border border-slate-200 rounded-lg text-xs"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="text-sm text-slate-500 py-8 text-center">
                Chọn một kỳ họp ở bên trái để xem Mã PIN và điểm danh Trợ giảng.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== BÁO CÁO TÌNH HÌNH HỌP TRỢ GIẢNG ==================== */}
      {isManager && tab === "report" && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Trợ giảng</th>
                  <th className="px-4 py-3 text-center">Tổng kỳ</th>
                  <th className="px-4 py-3 text-center">Có mặt</th>
                  <th className="px-4 py-3 text-center">Đi trễ</th>
                  <th className="px-4 py-3 text-center">Vắng CP</th>
                  <th className="px-4 py-3 text-center">Vắng KP</th>
                  <th className="px-4 py-3 text-center">Tỷ lệ họp</th>
                  <th className="px-4 py-3">Cơ sở đã dự họp gần đây</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.map((r) => (
                  <tr key={r.ta.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{r.ta.fullName}</div>
                      <div className="text-xs text-slate-500">{r.ta.email}</div>
                    </td>
                    <td className="px-4 py-3 text-center font-semibold">{r.totalMeetings}</td>
                    <td className="px-4 py-3 text-center text-emerald-700 font-bold">{r.present}</td>
                    <td className="px-4 py-3 text-center text-amber-700 font-bold">{r.late}</td>
                    <td className="px-4 py-3 text-center text-sky-700 font-semibold">{r.absentExcused}</td>
                    <td className="px-4 py-3 text-center text-red-600 font-bold">{r.absentUnexcused}</td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          r.rate >= 85
                            ? "bg-emerald-100 text-emerald-800"
                            : r.rate >= 60
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {r.rate}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div className="flex flex-wrap gap-1">
                        {r.history.slice(0, 4).map((h) => (
                          <span
                            key={h.meetingId}
                            className="px-2 py-0.5 rounded bg-slate-100 text-slate-700"
                            title={h.title}
                          >
                            {new Date(h.date).toLocaleDateString("vi-VN")}: {h.campusName}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal TG tự điểm danh họp bằng Mã PIN */}
      {checkinMeetingId && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg text-slate-900">Điểm danh họp Trợ giảng</h3>
              <button onClick={() => setCheckinMeetingId("")} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSelfCheckin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Cơ sở bạn đang tham gia họp
                </label>
                <select
                  required
                  value={checkinCampusId}
                  onChange={(e) => setCheckinCampusId(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm bg-white"
                >
                  {campuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nhập mã PIN 4 số tại phòng họp
                </label>
                <input
                  required
                  maxLength={6}
                  value={checkinPin}
                  onChange={(e) => setCheckinPin(e.target.value)}
                  placeholder="VD: 4829"
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-center font-mono text-lg tracking-widest font-bold"
                />
              </div>
              {err && <div className="text-xs text-red-600">{err}</div>}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-orange-600 text-white font-semibold text-sm hover:bg-orange-700"
              >
                Xác nhận có mặt
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal dời ngày họp (Admin / Phòng Giáo vụ) */}
      {rescheduleTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-lg text-slate-900">Điều chỉnh ngày họp</h3>
              <button onClick={() => setRescheduleTarget(null)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Kỳ họp: <strong>{rescheduleTarget.title}</strong> (mặc định đã cộng sẵn +1 tuần, bạn có thể đổi ngày tùy ý)
            </p>
            <form onSubmit={handleReschedule} className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Ngày mới</label>
                  <input
                    type="date"
                    required
                    value={rescheduleForm.newDate}
                    onChange={(e) => setRescheduleForm({ ...rescheduleForm, newDate: e.target.value })}
                    className="w-full px-2 py-2 border border-slate-300 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Bắt đầu</label>
                  <input
                    type="time"
                    value={rescheduleForm.startTime}
                    onChange={(e) => setRescheduleForm({ ...rescheduleForm, startTime: e.target.value })}
                    className="w-full px-2 py-2 border border-slate-300 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kết thúc</label>
                  <input
                    type="time"
                    value={rescheduleForm.endTime}
                    onChange={(e) => setRescheduleForm({ ...rescheduleForm, endTime: e.target.value })}
                    className="w-full px-2 py-2 border border-slate-300 rounded-xl text-xs"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 bg-orange-50 p-3 rounded-xl">
                <input
                  type="checkbox"
                  checked={rescheduleForm.shiftSubsequent}
                  onChange={(e) =>
                    setRescheduleForm({ ...rescheduleForm, shiftSubsequent: e.target.checked })
                  }
                />
                Dời luôn tất cả các kỳ họp định kỳ phía sau theo mốc ngày mới này
              </label>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-orange-600 text-white font-semibold text-sm hover:bg-orange-700"
              >
                Xác nhận đổi lịch họp
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal tạo lịch họp định kỳ cách 2 tuần */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg text-slate-900">Tạo lịch họp Trợ giảng</h3>
              <button onClick={() => setShowCreate(false)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateMeeting} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tiêu đề cuộc họp</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Ngày họp đầu</label>
                  <input
                    type="date"
                    required
                    value={form.meetingDate}
                    onChange={(e) => setForm({ ...form, meetingDate: e.target.value })}
                    className="w-full px-2 py-2 border border-slate-300 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Bắt đầu</label>
                  <input
                    type="time"
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    className="w-full px-2 py-2 border border-slate-300 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kết thúc</label>
                  <input
                    type="time"
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    className="w-full px-2 py-2 border border-slate-300 rounded-xl text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Cơ sở tổ chức</label>
                <select
                  value={form.campusId}
                  onChange={(e) => setForm({ ...form, campusId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                >
                  <option value="">Tất cả cơ sở (TG tự chọn cơ sở khi điểm danh)</option>
                  {campuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      Riêng {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.isRecurring}
                  onChange={(e) => setForm({ ...form, isRecurring: e.target.checked })}
                />
                Lặp lại định kỳ tự động
              </label>
              {form.isRecurring && (
                <div className="grid grid-cols-2 gap-2.5 bg-orange-50 p-3 rounded-xl">
                  <div>
                    <label className="block text-xs font-medium text-orange-900 mb-1">Cách nhau (tuần)</label>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={form.recurrenceWeeks}
                      onChange={(e) => setForm({ ...form, recurrenceWeeks: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 border border-orange-200 rounded-lg text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-orange-900 mb-1">Tạo sẵn số kỳ</label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={form.occurrences}
                      onChange={(e) => setForm({ ...form, occurrences: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 border border-orange-200 rounded-lg text-sm bg-white"
                    />
                  </div>
                </div>
              )}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-orange-600 text-white font-semibold text-sm hover:bg-orange-700"
              >
                Tạo lịch họp & Sinh mã PIN
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MeetingsPage() {
  return <AppShell>{(user) => <MeetingsContent user={user} />}</AppShell>;
}
