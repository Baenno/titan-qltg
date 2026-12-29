"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import AppShell, { AuthUser } from "@/components/AppShell";
import {
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Save,
  Phone,
  FileSpreadsheet,
  Plus,
  XCircle,
  CalendarDays,
  Edit3,
} from "lucide-react";

interface ClassDetail {
  id: string;
  classCode: string;
  grade: number;
  daysOfWeek: string | null;
  scheduleDays: number[];
  timeRange: string | null;
  rawTeachers: string | null;
  campus: { name: string };
  subject: { name: string };
  teachers: Array<{ dayLabel: string | null; teacher: { id: string; fullName: string } }>;
  tas: Array<{ ta: { id: string; fullName: string; phone: string | null; email: string } }>;
  students: Array<{
    id: string;
    status: "ACTIVE" | "PAUSED" | "DROPPED" | "TRANSFERRED";
    statusNote: string | null;
    student: {
      id: string;
      studentCode: string;
      fullName: string;
      contactName: string | null;
      contactPhone: string | null;
      schoolName: string | null;
    };
  }>;
  sessions: Array<{
    id: string;
    sessionDate: string;
    timeRange: string | null;
    status: "SCHEDULED" | "COMPLETED" | "CANCELLED" | "MAKEUP";
    topic: string | null;
    note: string | null;
    teacher: { fullName: string } | null;
    _count: { attendances: number };
  }>;
}

interface AcademicTerm {
  id: string;
  name: string;
  week1StartDate: string;
  totalWeeks: number;
}

interface AttendanceRow {
  studentId: string;
  studentCode: string;
  fullName: string;
  contactPhone: string | null;
  enrollmentStatus: string;
  attendanceStatus: "PRESENT" | "LATE" | "ABSENT_EXCUSED" | "ABSENT_UNEXCUSED";
  lateMinutes: number | null;
  attendanceNote: string;
  homeworkStatus: "COMPLETED" | "INCOMPLETE" | "NOT_DONE";
  homeworkNote: string;
  hasRecord?: boolean;
}

interface ExamItem {
  id: string;
  title: string;
  examDate: string;
  maxScore: number;
  scores: Array<{
    studentId: string;
    score: number | null;
    isAbsent: boolean;
    note: string | null;
  }>;
}

const ENROLL_BADGE: Record<string, { label: string; cls: string }> = {
  ACTIVE: { label: "Đang học", cls: "bg-emerald-100 text-emerald-800" },
  PAUSED: { label: "Bảo lưu", cls: "bg-amber-100 text-amber-800" },
  DROPPED: { label: "Nghỉ học", cls: "bg-red-100 text-red-700" },
  TRANSFERRED: { label: "Chuyển lớp", cls: "bg-slate-200 text-slate-700" },
};

const DAY_NAMES: Record<number, string> = {
  2: "Thứ 2",
  3: "Thứ 3",
  4: "Thứ 4",
  5: "Thứ 5",
  6: "Thứ 6",
  7: "Thứ 7",
  8: "CN",
};

function toYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getVnDay(d: Date): number {
  return d.getDay() === 0 ? 8 : d.getDay() + 1;
}

function ClassDetailContent({ user }: { user: AuthUser }) {
  const params = useParams();
  const classId = String(params.id);

  const [tab, setTab] = useState<"attendance" | "students" | "exams" | "sessions">("attendance");
  const [cls, setCls] = useState<ClassDetail | null>(null);
  const [term, setTerm] = useState<AcademicTerm | null>(null);
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [selectedDate, setSelectedDate] = useState<string>(toYMD(new Date()));

  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [sessionSaved, setSessionSaved] = useState(false);
  const [topic, setTopic] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  // Tạo buổi nghỉ / dạy bù
  const [showNewSession, setShowNewSession] = useState(false);
  const [sessionForm, setSessionForm] = useState({
    sessionDate: toYMD(new Date()),
    status: "MAKEUP",
    topic: "",
    note: "",
  });

  // Điểm thi
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [scoreDraft, setScoreDraft] = useState<
    Record<string, { score: string; isAbsent: boolean; note: string }>
  >({});
  const [newExamTitle, setNewExamTitle] = useState("");
  const [newExamDate, setNewExamDate] = useState(toYMD(new Date()));

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const loadClass = useCallback(async () => {
    const res = await fetch(`/api/classes/${classId}`);
    if (!res.ok) return;
    const data = await res.json();
    setCls(data.class);
  }, [classId]);

  const loadTerm = useCallback(async () => {
    const res = await fetch("/api/terms");
    if (!res.ok) return;
    const data = await res.json();
    if (data.currentTerm) {
      const ct: AcademicTerm = data.currentTerm;
      setTerm(ct);
      // Tự tính tuần hiện tại so với ngày bắt đầu Tuần 1
      const start = new Date(ct.week1StartDate);
      start.setHours(0, 0, 0, 0);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffDays = Math.floor((today.getTime() - start.getTime()) / (24 * 3600 * 1000));
      const wk = Math.floor(diffDays / 7) + 1;
      setSelectedWeek(Math.min(ct.totalWeeks, Math.max(1, wk)));
    }
  }, []);

  const loadAttendanceByDate = useCallback(
    async (dateStr: string) => {
      if (!dateStr) return;
      const res = await fetch(`/api/classes/${classId}/attendance-by-date?date=${dateStr}`);
      if (!res.ok) return;
      const data = await res.json();
      setRows(data.rows || []);
      setSessionSaved(Boolean(data.session));
      setTopic(data.session?.topic || "");
    },
    [classId]
  );

  const loadExams = useCallback(async () => {
    const res = await fetch(`/api/classes/${classId}/exams`);
    if (!res.ok) return;
    const data = await res.json();
    setExams(data.exams || []);
    if (data.exams?.length > 0 && !selectedExamId) {
      setSelectedExamId(data.exams[0].id);
    }
  }, [classId, selectedExamId]);

  useEffect(() => {
    loadClass();
    loadTerm();
    loadExams();
  }, [loadClass, loadTerm, loadExams]);

  // Tính danh sách các buổi học trong Tuần đang chọn dựa trên TKB của lớp (1, 2 hoặc 3 buổi/tuần)
  const weekSessions = useMemo(() => {
    if (!term) return [];
    const base = new Date(term.week1StartDate);
    base.setHours(0, 0, 0, 0);
    const weekStart = new Date(base);
    weekStart.setDate(base.getDate() + (selectedWeek - 1) * 7);

    const scheduleDays = cls?.scheduleDays || [];
    const dates: Array<{ dateStr: string; vnDay: number; label: string }> = [];

    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      const vnDay = getVnDay(d);
      if (scheduleDays.length === 0 || scheduleDays.includes(vnDay)) {
        dates.push({
          dateStr: toYMD(d),
          vnDay,
          label: `${DAY_NAMES[vnDay]} (${d.getDate()}/${d.getMonth() + 1})`,
        });
      }
    }
    return dates;
  }, [term, selectedWeek, cls?.scheduleDays]);

  // Khi đổi tuần, tự động chọn buổi hôm nay (nếu nằm trong tuần) hoặc buổi đầu tiên của tuần đó
  useEffect(() => {
    if (weekSessions.length === 0) return;
    const todayStr = toYMD(new Date());
    const matchToday = weekSessions.find((w) => w.dateStr === todayStr);
    if (matchToday) {
      setSelectedDate(matchToday.dateStr);
    } else if (!weekSessions.some((w) => w.dateStr === selectedDate)) {
      setSelectedDate(weekSessions[0].dateStr);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWeek, term?.id, cls?.id]);

  // Tải danh sách điểm danh mỗi khi đổi ngày
  useEffect(() => {
    if (selectedDate) loadAttendanceByDate(selectedDate);
  }, [selectedDate, loadAttendanceByDate]);

  useEffect(() => {
    const exam = exams.find((e) => e.id === selectedExamId);
    if (!exam || !cls) return;
    const draft: Record<string, { score: string; isAbsent: boolean; note: string }> = {};
    for (const en of cls.students) {
      const existing = exam.scores.find((s) => s.studentId === en.student.id);
      draft[en.student.id] = {
        score: existing?.score !== null && existing?.score !== undefined ? String(existing.score) : "",
        isAbsent: existing?.isAbsent || false,
        note: existing?.note || "",
      };
    }
    setScoreDraft(draft);
  }, [selectedExamId, exams, cls]);

  async function handleSaveAttendance() {
    setSaving(true);
    const activeItems = rows.filter((r) => r.enrollmentStatus === "ACTIVE");
    const res = await fetch(`/api/classes/${classId}/attendance-by-date`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: selectedDate, items: activeItems, topic }),
    });
    setSaving(false);
    if (res.ok) {
      setSessionSaved(true);
      showToast(`Đã lưu điểm danh ngày ${selectedDate} cho ${activeItems.length} học sinh!`);
      loadClass();
    }
  }

  async function handleCreateSession(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/classes/${classId}/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sessionForm),
    });
    if (res.ok) {
      setShowNewSession(false);
      setSelectedDate(sessionForm.sessionDate);
      await loadClass();
      showToast("Đã cập nhật lịch nghỉ / dạy bù!");
    }
  }

  function setAllPresent() {
    setRows((prev) =>
      prev.map((r) =>
        r.enrollmentStatus === "ACTIVE"
          ? { ...r, attendanceStatus: "PRESENT", lateMinutes: null }
          : r
      )
    );
  }

  function updateRow(studentId: string, patch: Partial<AttendanceRow>) {
    setRows((prev) => prev.map((r) => (r.studentId === studentId ? { ...r, ...patch } : r)));
  }

  async function handleChangeEnrollment(studentId: string, status: string) {
    const statusNote =
      status === "ACTIVE"
        ? ""
        : prompt("Nhập ghi chú lý do bảo lưu / nghỉ học / chuyển lớp (có thể để trống):") || "";
    const res = await fetch("/api/students", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_enrollment", classId, studentId, status, statusNote }),
    });
    if (res.ok) {
      showToast("Đã cập nhật trạng thái học sinh!");
      loadClass();
      loadAttendanceByDate(selectedDate);
    }
  }

  async function handleCreateExam(e: React.FormEvent) {
    e.preventDefault();
    if (!newExamTitle.trim()) return;
    const res = await fetch(`/api/classes/${classId}/exams`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newExamTitle, examDate: newExamDate, maxScore: 10 }),
    });
    const data = await res.json();
    if (res.ok && data.exam) {
      setNewExamTitle("");
      await loadExams();
      setSelectedExamId(data.exam.id);
      showToast("Đã tạo đợt kiểm tra mới!");
    }
  }

  async function handleSaveScores() {
    if (!selectedExamId || !cls) return;
    setSaving(true);
    const scores = cls.students
      .filter((s) => s.status === "ACTIVE")
      .map((s) => {
        const d = scoreDraft[s.student.id] || { score: "", isAbsent: false, note: "" };
        return {
          studentId: s.student.id,
          score: d.score !== "" ? Number(d.score) : null,
          isAbsent: d.isAbsent,
          note: d.note,
        };
      });
    const res = await fetch(`/api/classes/${classId}/exams`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_scores", examId: selectedExamId, scores }),
    });
    setSaving(false);
    if (res.ok) {
      showToast("Đã lưu bảng điểm kiểm tra!");
      loadExams();
    }
  }

  if (!cls) {
    return <div className="text-sm text-slate-500">Đang tải thông tin lớp học...</div>;
  }

  const activeRows = rows.filter((r) => r.enrollmentStatus === "ACTIVE");
  const presentCount = activeRows.filter((r) => r.attendanceStatus === "PRESENT").length;
  const lateCount = activeRows.filter((r) => r.attendanceStatus === "LATE").length;
  const absentCount = activeRows.filter(
    (r) => r.attendanceStatus === "ABSENT_EXCUSED" || r.attendanceStatus === "ABSENT_UNEXCUSED"
  ).length;

  const weekOptions = term
    ? Array.from({ length: term.totalWeeks }, (_, i) => {
        const wkNum = i + 1;
        const s = new Date(term.week1StartDate);
        s.setDate(s.getDate() + i * 7);
        const e = new Date(s);
        e.setDate(s.getDate() + 6);
        return {
          num: wkNum,
          label: `Tuần ${wkNum} (${s.getDate()}/${s.getMonth() + 1} – ${e.getDate()}/${e.getMonth() + 1})`,
        };
      })
    : [];

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium">
          {toast}
        </div>
      )}

      {/* Header lớp */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm">
        <Link href="/classes" className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 mb-2">
          <ArrowLeft className="w-3.5 h-3.5" /> Quay lại danh sách lớp
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{cls.classCode}</h1>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-orange-50 text-orange-700">
                {cls.campus.name}
              </span>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                {cls.subject.name} • Khối {cls.grade}
              </span>
            </div>
            <div className="text-xs sm:text-sm text-slate-600 mt-1.5 space-y-0.5">
              <div>
                <strong>Lịch học:</strong> Thứ {cls.daysOfWeek || "-"} ({cls.timeRange || "-"})
                {cls.scheduleDays.length > 0 && (
                  <span className="ml-1.5 text-orange-700 font-semibold">
                    • {cls.scheduleDays.length} buổi/tuần
                  </span>
                )}
              </div>
              <div>
                <strong>Giáo viên:</strong>{" "}
                {cls.teachers.length > 0
                  ? cls.teachers
                      .map((t) => `${t.teacher.fullName}${t.dayLabel ? ` (Thứ ${t.dayLabel})` : ""}`)
                      .join(" • ")
                  : cls.rawTeachers || "Chưa gán"}
              </div>
              <div>
                <strong>Trợ giảng:</strong>{" "}
                {cls.tas.map((t) => `${t.ta.fullName}${t.ta.phone ? ` (${t.ta.phone})` : ""}`).join(", ") || "Chưa gán"}
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <a
              href={`/api/export?report=attendance&classId=${cls.id}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Xuất Excel
            </a>
            <button
              onClick={() => setShowNewSession(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700"
            >
              <CalendarPlus className="w-4 h-4" /> Báo nghỉ / Buổi bù
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1.5 mt-4 pt-3 border-t border-slate-100 overflow-x-auto">
          {[
            { id: "attendance", label: "Điểm danh & BTVN" },
            { id: "students", label: `Học sinh (${cls.students.length})` },
            { id: "exams", label: `Điểm thi (${exams.length})` },
            { id: "sessions", label: `Lịch sử buổi (${cls.sessions.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                tab === t.id
                  ? "bg-orange-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: ĐIỂM DANH THEO TUẦN HỌC & BUỔI TRONG TUẦN (TRỰC QUAN 1 CHẠM) */}
      {tab === "attendance" && (
        <div className="space-y-3 pb-16">
          {/* Thanh chọn Tuần học + Buổi học theo TKB */}
          <div className="bg-white rounded-2xl p-4 border border-orange-200 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <CalendarDays className="w-4 h-4 text-orange-600 shrink-0" />
                {term && (
                  <span className="text-xs font-bold text-orange-800 bg-orange-50 px-2.5 py-1 rounded-lg">
                    {term.name}
                  </span>
                )}
                <select
                  value={selectedWeek}
                  onChange={(e) => setSelectedWeek(Number(e.target.value))}
                  className="px-3 py-1.5 border border-orange-300 rounded-xl text-sm font-semibold bg-white text-slate-900"
                >
                  {weekOptions.map((w) => (
                    <option key={w.num} value={w.num}>
                      {w.label}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-xl text-xs bg-white"
                  title="Hoặc chọn ngày bất kỳ (buổi bù)"
                />
              </div>

              {sessionSaved ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
                  <Edit3 className="w-3.5 h-3.5" /> Đã lưu • Có thể cập nhật / sửa lại
                </span>
              ) : (
                <span className="text-xs font-medium text-amber-700 bg-amber-50 px-3 py-1 rounded-full">
                  Chưa lưu buổi này — tích chọn và bấm Lưu
                </span>
              )}
            </div>

            {/* Các nút chọn nhanh Buổi trong tuần (1, 2 hoặc 3 buổi theo TKB lớp) */}
            {weekSessions.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-slate-500 font-medium">Buổi trong tuần:</span>
                {weekSessions.map((ws) => (
                  <button
                    key={ws.dateStr}
                    type="button"
                    onClick={() => setSelectedDate(ws.dateStr)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                      selectedDate === ws.dateStr
                        ? "bg-orange-600 text-white border-orange-600 shadow-sm"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50 hover:border-orange-300"
                    }`}
                  >
                    {ws.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Nội dung buổi học (tùy chọn)..."
                className="flex-1 px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={setAllPresent}
                  className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100"
                >
                  Tất cả có mặt
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveAttendance}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-xs sm:text-sm font-semibold hover:bg-orange-700 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" /> {saving ? "Đang lưu..." : sessionSaved ? "Cập nhật điểm danh" : "Lưu điểm danh"}
                </button>
              </div>
            </div>
          </div>

          {/* Thống kê nhanh */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl py-2">
              <div className="text-lg font-bold text-emerald-700">{presentCount}</div>
              <div className="text-[11px] text-emerald-700 font-medium">Có mặt</div>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-xl py-2">
              <div className="text-lg font-bold text-amber-700">{lateCount}</div>
              <div className="text-[11px] text-amber-700 font-medium">Đi trễ</div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-xl py-2">
              <div className="text-lg font-bold text-red-700">{absentCount}</div>
              <div className="text-[11px] text-red-700 font-medium">Vắng</div>
            </div>
          </div>

          {/* Danh sách HS hiện ngay để tích chọn 1 chạm */}
          <div className="space-y-2.5">
            {activeRows.map((r, idx) => (
              <div key={r.studentId} className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/students/${r.studentId}`}
                      className="font-bold text-sm sm:text-base text-slate-900 hover:text-orange-600 hover:underline"
                    >
                      {idx + 1}. {r.fullName}
                    </Link>
                    <div className="text-xs text-slate-500">
                      Mã HS: {r.studentCode}
                      {r.contactPhone ? ` • PH: ${r.contactPhone}` : ""}
                    </div>
                  </div>
                  {r.contactPhone && (
                    <a
                      href={`tel:${r.contactPhone}`}
                      className="p-2 rounded-lg bg-slate-100 text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                      title="Gọi phụ huynh"
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                  )}
                </div>

                {/* 4 nút điểm danh 1 chạm */}
                <div className="grid grid-cols-4 gap-1.5 mt-3">
                  {[
                    { val: "PRESENT", label: "Có mặt", active: "bg-emerald-600 text-white border-emerald-600" },
                    { val: "LATE", label: "Đi trễ", active: "bg-amber-500 text-white border-amber-500" },
                    { val: "ABSENT_EXCUSED", label: "Vắng CP", active: "bg-sky-600 text-white border-sky-600" },
                    { val: "ABSENT_UNEXCUSED", label: "Vắng KP", active: "bg-red-600 text-white border-red-600" },
                  ].map((btn) => (
                    <button
                      key={btn.val}
                      type="button"
                      onClick={() =>
                        updateRow(r.studentId, {
                          attendanceStatus: btn.val as AttendanceRow["attendanceStatus"],
                          lateMinutes: btn.val === "LATE" ? r.lateMinutes || 10 : null,
                        })
                      }
                      className={`py-2 px-1 rounded-xl text-xs font-semibold border transition ${
                        r.attendanceStatus === btn.val
                          ? btn.active
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>

                {r.attendanceStatus === "LATE" && (
                  <div className="mt-2.5 flex items-center gap-1.5 flex-wrap bg-amber-50 p-2 rounded-xl">
                    <Clock className="w-3.5 h-3.5 text-amber-700" />
                    <span className="text-xs font-medium text-amber-800">Trễ:</span>
                    {[5, 10, 15, 20, 30].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => updateRow(r.studentId, { lateMinutes: m })}
                        className={`px-2 py-1 rounded-lg text-xs font-semibold ${
                          r.lateMinutes === m
                            ? "bg-amber-600 text-white"
                            : "bg-white text-amber-800 border border-amber-200"
                        }`}
                      >
                        {m}p
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      value={r.lateMinutes || ""}
                      onChange={(e) => updateRow(r.studentId, { lateMinutes: Number(e.target.value) })}
                      className="w-16 px-2 py-1 rounded-lg border border-amber-300 text-xs bg-white"
                      placeholder="phút"
                    />
                  </div>
                )}

                <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-slate-500">BTVN:</span>
                    {[
                      { val: "COMPLETED", label: "Đủ", cls: "bg-emerald-100 text-emerald-800 border-emerald-300" },
                      { val: "INCOMPLETE", label: "Thiếu", cls: "bg-amber-100 text-amber-800 border-amber-300" },
                      { val: "NOT_DONE", label: "Không làm", cls: "bg-red-100 text-red-700 border-red-300" },
                    ].map((hw) => (
                      <button
                        key={hw.val}
                        type="button"
                        onClick={() =>
                          updateRow(r.studentId, {
                            homeworkStatus: hw.val as AttendanceRow["homeworkStatus"],
                          })
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                          r.homeworkStatus === hw.val
                            ? hw.cls
                            : "bg-white text-slate-500 border-slate-200"
                        }`}
                      >
                        {hw.label}
                      </button>
                    ))}
                  </div>
                  <input
                    value={r.attendanceNote}
                    onChange={(e) => updateRow(r.studentId, { attendanceNote: e.target.value })}
                    placeholder="Ghi chú buổi học / lý do vắng..."
                    className="flex-1 px-2.5 py-1 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>
            ))}
            {activeRows.length === 0 && (
              <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-slate-200">
                Lớp này chưa có học sinh nào đang học.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DANH SÁCH HỌC SINH & TRẠNG THÁI */}
      {tab === "students" && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Mã HS</th>
                  <th className="px-4 py-3">Họ tên (bấm xem hồ sơ)</th>
                  <th className="px-4 py-3">Trường</th>
                  <th className="px-4 py-3">Phụ huynh / SĐT</th>
                  <th className="px-4 py-3">Trạng thái trong lớp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cls.students.map((en) => {
                  const badge = ENROLL_BADGE[en.status];
                  return (
                    <tr key={en.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs">{en.student.studentCode}</td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/students/${en.student.id}`}
                          className="font-semibold text-orange-700 hover:underline"
                        >
                          {en.student.fullName}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{en.student.schoolName || "-"}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{en.student.contactName || "-"}</div>
                        <div className="font-mono">{en.student.contactPhone || ""}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <select
                            value={en.status}
                            onChange={(e) => handleChangeEnrollment(en.student.id, e.target.value)}
                            className={`text-xs font-semibold px-2.5 py-1 rounded-lg border-0 ${badge.cls}`}
                          >
                            <option value="ACTIVE">Đang học</option>
                            <option value="PAUSED">Bảo lưu</option>
                            <option value="DROPPED">Nghỉ học</option>
                            <option value="TRANSFERRED">Chuyển lớp</option>
                          </select>
                          {en.statusNote && (
                            <span className="text-xs text-slate-500">({en.statusNote})</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ĐIỂM THI / KIỂM TRA */}
      {tab === "exams" && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateExam}
            className="bg-white rounded-2xl p-4 border border-slate-200 flex flex-col sm:flex-row gap-2.5"
          >
            <input
              required
              value={newExamTitle}
              onChange={(e) => setNewExamTitle(e.target.value)}
              placeholder="Tên bài kiểm tra mới (VD: Kiểm tra chương 1)..."
              className="flex-1 px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
            <input
              type="date"
              value={newExamDate}
              onChange={(e) => setNewExamDate(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700"
            >
              <Plus className="w-4 h-4" /> Tạo bài kiểm tra
            </button>
          </form>

          {exams.length > 0 && (
            <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <select
                  value={selectedExamId}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-xl text-sm font-semibold bg-white"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({new Date(ex.examDate).toLocaleDateString("vi-VN")})
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleSaveScores}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
                >
                  <Save className="w-4 h-4" /> {saving ? "Đang lưu..." : "Lưu bảng điểm"}
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs text-slate-600 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Mã HS</th>
                      <th className="px-3 py-2.5">Họ tên</th>
                      <th className="px-3 py-2.5 w-28">Điểm (/10)</th>
                      <th className="px-3 py-2.5 w-24">Vắng thi</th>
                      <th className="px-3 py-2.5">Nhận xét</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cls.students
                      .filter((s) => s.status === "ACTIVE")
                      .map((en) => {
                        const d = scoreDraft[en.student.id] || { score: "", isAbsent: false, note: "" };
                        return (
                          <tr key={en.id}>
                            <td className="px-3 py-2 font-mono text-xs">{en.student.studentCode}</td>
                            <td className="px-3 py-2 font-semibold">
                              <Link href={`/students/${en.student.id}`} className="hover:text-orange-600 hover:underline">
                                {en.student.fullName}
                              </Link>
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="number"
                                step="0.25"
                                min="0"
                                max="10"
                                disabled={d.isAbsent}
                                value={d.score}
                                onChange={(e) =>
                                  setScoreDraft((prev) => ({
                                    ...prev,
                                    [en.student.id]: { ...d, score: e.target.value },
                                  }))
                                }
                                className="w-20 px-2 py-1 border border-slate-300 rounded-lg text-sm"
                              />
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="checkbox"
                                checked={d.isAbsent}
                                onChange={(e) =>
                                  setScoreDraft((prev) => ({
                                    ...prev,
                                    [en.student.id]: { ...d, isAbsent: e.target.checked, score: "" },
                                  }))
                                }
                              />
                            </td>
                            <td className="px-3 py-2">
                              <input
                                value={d.note}
                                onChange={(e) =>
                                  setScoreDraft((prev) => ({
                                    ...prev,
                                    [en.student.id]: { ...d, note: e.target.value },
                                  }))
                                }
                                placeholder="Nhận xét..."
                                className="w-full px-2 py-1 border border-slate-200 rounded-lg text-xs"
                              />
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: LỊCH SỬ BUỔI HỌC */}
      {tab === "sessions" && (
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {cls.sessions.map((s) => (
            <div key={s.id} className="p-4 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">
                    {new Date(s.sessionDate).toLocaleDateString("vi-VN")}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      s.status === "CANCELLED"
                        ? "bg-red-100 text-red-700"
                        : s.status === "MAKEUP"
                        ? "bg-purple-100 text-purple-800"
                        : s.status === "COMPLETED"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {s.status === "CANCELLED"
                      ? "NGHỈ"
                      : s.status === "MAKEUP"
                      ? "DẠY BÙ"
                      : s.status === "COMPLETED"
                      ? `ĐÃ ĐIỂM DANH (${s._count.attendances} HS)`
                      : "THEO LỊCH"}
                  </span>
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  {s.topic || "Chưa ghi nội dung"} {s.note ? `• Ghi chú: ${s.note}` : ""}
                </div>
              </div>
              <button
                onClick={() => {
                  setSelectedDate(toYMD(new Date(s.sessionDate)));
                  setTab("attendance");
                }}
                className="text-xs font-semibold text-orange-600 hover:underline"
              >
                Xem / Sửa điểm danh →
              </button>
            </div>
          ))}
          {cls.sessions.length === 0 && (
            <div className="p-6 text-center text-sm text-slate-500">Chưa có buổi học nào được lưu.</div>
          )}
        </div>
      )}

      {/* Modal báo nghỉ / tạo buổi bù */}
      {showNewSession && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg text-slate-900">Báo nghỉ / Tạo buổi dạy bù</h3>
              <button onClick={() => setShowNewSession(false)} className="text-slate-400">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSession} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Ngày</label>
                <input
                  type="date"
                  required
                  value={sessionForm.sessionDate}
                  onChange={(e) => setSessionForm({ ...sessionForm, sessionDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Loại buổi</label>
                <select
                  value={sessionForm.status}
                  onChange={(e) => setSessionForm({ ...sessionForm, status: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                >
                  <option value="MAKEUP">Buổi học bù (Dạy bù)</option>
                  <option value="CANCELLED">Đánh dấu nghỉ buổi này</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Ghi chú / Lý do</label>
                <input
                  value={sessionForm.note}
                  onChange={(e) => setSessionForm({ ...sessionForm, note: e.target.value })}
                  placeholder="VD: Bù cho buổi thứ 4 nghỉ lễ..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-orange-600 text-white font-semibold text-sm hover:bg-orange-700 flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> Xác nhận
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ClassDetailPage() {
  return <AppShell>{(user) => <ClassDetailContent user={user} />}</AppShell>;
}
