"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import AppShell, { AuthUser } from "@/components/AppShell";
import {
  parseTemplateStructure,
  computeSectionMax,
  computeScoreFromDetails,
} from "@/lib/exam-templates";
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
  Upload,
  Download,
  ArrowUpDown,
  PhoneCall,
  UserPlus,
  ShieldAlert,
  Lock,
  Trash2,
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
  substitutes?: Array<{
    id: string;
    startDate: string;
    endDate: string;
    sessionCount: number;
    note: string | null;
    substituteTa: { id: string; fullName: string; phone: string | null; email: string };
    assignedBy?: { fullName: string } | null;
  }>;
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
      secondaryPhone: string | null;
      schoolName: string | null;
    };
  }>;
  sessions: Array<{
    id: string;
    sessionDate: string;
    timeRange: string | null;
    status: "SCHEDULED" | "COMPLETED" | "CANCELLED" | "MAKEUP";
    topic: string | null;
    homeworkTotal?: number | null;
    note: string | null;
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
  contactName: string | null;
  contactPhone: string | null;
  secondaryPhone: string | null;
  enrollmentStatus: string;
  attendanceStatus: "PRESENT" | "LATE" | "ABSENT_EXCUSED" | "ABSENT_UNEXCUSED";
  lateMinutes: number | null;
  attendanceNote: string;
  contactedParent: string;
  contactReason: string;
  homeworkStatus: "COMPLETED" | "INCOMPLETE" | "NOT_DONE";
  completedCount: number | null;
  homeworkNote: string;
  cumHomeworkDone: number;
  cumHomeworkTotal: number;
}

interface ExamTemplateItem {
  id: string;
  code: string;
  name: string;
  structureJson: string;
}

interface ExamItem {
  id: string;
  title: string;
  examType: string;
  examDate: string;
  maxScore: number;
  template: ExamTemplateItem | null;
  scores: Array<{
    studentId: string;
    score: number | null;
    detailsJson: string | null;
    isAbsent: boolean;
    note: string | null;
  }>;
}

interface ParentCallCampaign {
  id: string;
  title: string;
  monthKey: string;
  dueAt: string;
  note: string | null;
}

interface ParentCallLog {
  campaignId: string;
  studentId: string;
  isCalled: boolean;
  contactTarget: string | null;
  calledAt: string | null;
  summary: string | null;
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

  const [tab, setTab] = useState<"attendance" | "parent_calls" | "exams" | "students" | "sessions">(
    "attendance"
  );
  const [cls, setCls] = useState<ClassDetail | null>(null);
  const [term, setTerm] = useState<AcademicTerm | null>(null);
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [selectedDate, setSelectedDate] = useState<string>(toYMD(new Date()));

  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [sessionSaved, setSessionSaved] = useState(false);
  const [topic, setTopic] = useState("");
  const [homeworkTotal, setHomeworkTotal] = useState<string>("");
  const [dayProgress, setDayProgress] = useState<{
    activeStudentsCount: number;
    attendanceDone: boolean;
    attendanceCount: number;
    homeworkDone: boolean;
    homeworkTotal: number | null;
    homeworkGradedCount: number;
    taAbsentToday: boolean;
    taTimesheets: Array<{
      id: string;
      userId: string | null;
      taName: string;
      status: string;
      isSubstitute: boolean;
      substituteName: string | null;
      studentCountSnapshot: number | null;
      isLockedByConsultant: boolean;
      lockedByName: string | null;
    }>;
  } | null>(null);
  const [perms, setPerms] = useState({
    canEditAttendance: user.role === "ADMIN" || user.role === "TA",
    canEditHomework: user.role === "ADMIN" || user.role === "TA",
    canEditParentCalls: user.role === "ADMIN" || user.role === "TA",
    isReadOnly: user.role === "ACADEMIC_AFFAIRS" || user.role === "MANAGEMENT_TEAM",
  });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  // Thêm TG đi thay tạm thời
  const canManageSubstitutes = user.role !== "TA";
  const [showAddSub, setShowAddSub] = useState(false);
  const [allTAs, setAllTAs] = useState<Array<{ id: string; fullName: string; phone: string | null }>>([]);
  const [subSearch, setSubSearch] = useState("");
  const [subForm, setSubForm] = useState({
    substituteTaId: "",
    startDate: toYMD(new Date()),
    sessionCount: 1,
    note: "",
  });

  // Báo nghỉ / buổi bù
  const [showNewSession, setShowNewSession] = useState(false);
  const [sessionForm, setSessionForm] = useState({
    sessionDate: toYMD(new Date()),
    status: "MAKEUP",
    topic: "",
    note: "",
  });

  // Gọi PH hàng tháng
  const [campaigns, setCampaigns] = useState<ParentCallCampaign[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState("");
  const [callLogs, setCallLogs] = useState<ParentCallLog[]>([]);
  const [callDraft, setCallDraft] = useState<
    Record<string, { isCalled: boolean; contactTarget: string; summary: string }>
  >({});

  // Điểm thi + Kho biểu mẫu + Sort + Upload Excel
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [templates, setTemplates] = useState<ExamTemplateItem[]>([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [examSort, setExamSort] = useState<"default" | "score_desc">("default");
  const [scoreDraft, setScoreDraft] = useState<
    Record<
      string,
      {
        score: string;
        isAbsent: boolean;
        note: string;
        details: Record<string, string>;
      }
    >
  >({});
  const [newExamTitle, setNewExamTitle] = useState("");
  const [newExamDate, setNewExamDate] = useState(toYMD(new Date()));
  const [newExamTemplateId, setNewExamTemplateId] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3200);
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
      setDayProgress(data.dayProgress || null);
      if (data.permissions) setPerms(data.permissions);
      setTopic(data.session?.topic || "");
      setHomeworkTotal(
        data.session?.homeworkTotal !== null && data.session?.homeworkTotal !== undefined
          ? String(data.session.homeworkTotal)
          : ""
      );
    },
    [classId]
  );

  const loadParentCalls = useCallback(async () => {
    const res = await fetch(`/api/classes/${classId}/parent-calls`);
    if (!res.ok) return;
    const data = await res.json();
    setCampaigns(data.campaigns || []);
    setCallLogs(data.logs || []);
    if (data.campaigns?.length > 0 && !selectedCampaignId) {
      setSelectedCampaignId(data.campaigns[0].id);
    }
  }, [classId, selectedCampaignId]);

  const loadExams = useCallback(async () => {
    const [eRes, tRes] = await Promise.all([
      fetch(`/api/classes/${classId}/exams`),
      fetch("/api/exam-templates"),
    ]);
    if (eRes.ok) {
      const data = await eRes.json();
      setExams(data.exams || []);
      if (data.exams?.length > 0 && !selectedExamId) {
        setSelectedExamId(data.exams[0].id);
      }
    }
    if (tRes.ok) {
      const tData = await tRes.json();
      setTemplates(tData.templates || []);
    }
  }, [classId, selectedExamId]);

  useEffect(() => {
    loadClass();
    loadTerm();
    loadExams();
    loadParentCalls();
  }, [loadClass, loadTerm, loadExams, loadParentCalls]);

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

  useEffect(() => {
    if (selectedDate) loadAttendanceByDate(selectedDate);
  }, [selectedDate, loadAttendanceByDate]);

  // Đồng bộ draft gọi PH hàng tháng
  useEffect(() => {
    if (!selectedCampaignId || !cls) return;
    const d: typeof callDraft = {};
    for (const en of cls.students.filter((s) => s.status === "ACTIVE")) {
      const log = callLogs.find(
        (l) => l.campaignId === selectedCampaignId && l.studentId === en.student.id
      );
      d[en.student.id] = {
        isCalled: Boolean(log?.isCalled),
        contactTarget: log?.contactTarget || en.student.contactName || "Phụ huynh chính",
        summary: log?.summary || "",
      };
    }
    setCallDraft(d);
  }, [selectedCampaignId, callLogs, cls]);

  // Đồng bộ draft bảng điểm thi (hỗ trợ cả thường xuyên & chi tiết từng câu)
  useEffect(() => {
    const exam = exams.find((e) => e.id === selectedExamId);
    if (!exam || !cls) return;
    const draft: typeof scoreDraft = {};
    for (const en of cls.students) {
      const existing = exam.scores.find((s) => s.studentId === en.student.id);
      const parsedDetails: Record<string, string> = {};
      if (existing?.detailsJson) {
        try {
          const obj = JSON.parse(existing.detailsJson) as Record<string, number | null>;
          for (const [k, v] of Object.entries(obj)) {
            parsedDetails[k] = v !== null && v !== undefined ? String(v) : "";
          }
        } catch {
          // ignore
        }
      }
      draft[en.student.id] = {
        score:
          existing?.score !== null && existing?.score !== undefined ? String(existing.score) : "",
        isAbsent: existing?.isAbsent || false,
        note: existing?.note || "",
        details: parsedDetails,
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
      body: JSON.stringify({
        date: selectedDate,
        items: activeItems,
        topic,
        homeworkTotal: homeworkTotal !== "" ? Number(homeworkTotal) : null,
      }),
    });
    setSaving(false);
    if (res.ok) {
      setSessionSaved(true);
      showToast(
        perms.canEditHomework
          ? `Đã lưu điểm danh & BTVN ngày ${selectedDate} cho ${activeItems.length} HS!`
          : `Đã lưu điểm danh thay ngày ${selectedDate} cho ${activeItems.length} HS!`
      );
      loadAttendanceByDate(selectedDate);
      loadClass();
    } else {
      const errData = await res.json().catch(() => ({}));
      showToast(errData.error || "Không thể lưu điểm danh");
    }
  }

  async function openAddSubModal() {
    setShowAddSub(true);
    if (allTAs.length === 0) {
      const res = await fetch("/api/tas?limit=250");
      if (res.ok) {
        const d = await res.json();
        setAllTAs((d.tas || []).map((t: { id: string; fullName: string; phone: string | null }) => ({
          id: t.id,
          fullName: t.fullName,
          phone: t.phone,
        })));
      }
    }
  }

  async function handleAddSubstitute(e: React.FormEvent) {
    e.preventDefault();
    if (!subForm.substituteTaId) return;
    const res = await fetch("/api/substitutes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        classId,
        substituteTaId: subForm.substituteTaId,
        replacedTaId: cls?.tas[0]?.ta.id || null,
        startDate: subForm.startDate,
        sessionCount: Number(subForm.sessionCount || 1),
        note: subForm.note,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      setShowAddSub(false);
      setSubForm({ substituteTaId: "", startDate: toYMD(new Date()), sessionCount: 1, note: "" });
      showToast("Đã thêm Trợ giảng đi thay tạm thời!");
      loadClass();
      loadAttendanceByDate(selectedDate);
    } else {
      alert(d.error || "Không thể thêm TG đi thay");
    }
  }

  async function handleRemoveSubstitute(subId: string) {
    if (!confirm("Hủy phân công Trợ giảng đi thay này?")) return;
    const res = await fetch(`/api/substitutes?id=${subId}`, { method: "DELETE" });
    if (res.ok) {
      showToast("Đã hủy phân công TG đi thay!");
      loadClass();
    }
  }

  async function handleSaveParentCalls() {
    if (!selectedCampaignId || !cls) return;
    setSaving(true);
    const items = cls.students
      .filter((s) => s.status === "ACTIVE")
      .map((s) => ({
        studentId: s.student.id,
        ...(callDraft[s.student.id] || { isCalled: false, contactTarget: "", summary: "" }),
      }));
    const res = await fetch(`/api/classes/${classId}/parent-calls`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campaignId: selectedCampaignId, items }),
    });
    setSaving(false);
    if (res.ok) {
      showToast("Đã lưu báo cáo gọi Phụ huynh hàng tháng!");
      loadParentCalls();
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
      body: JSON.stringify({
        title: newExamTitle,
        examDate: newExamDate,
        examType: newExamTemplateId ? "FINAL" : "REGULAR",
        templateId: newExamTemplateId || null,
        maxScore: 10,
      }),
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
    const activeExam = exams.find((e) => e.id === selectedExamId);
    const scores = cls.students
      .filter((s) => s.status === "ACTIVE")
      .map((s) => {
        const d = scoreDraft[s.student.id] || { score: "", isAbsent: false, note: "", details: {} };
        const detailsNum: Record<string, number | null> = {};
        for (const [k, v] of Object.entries(d.details || {})) {
          detailsNum[k] = v !== "" ? Number(v.replace(",", ".")) : null;
        }
        return {
          studentId: s.student.id,
          score: d.score !== "" ? Number(d.score) : null,
          details: activeExam?.template ? detailsNum : undefined,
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
      showToast("Đã lưu bảng điểm!");
      loadExams();
    }
  }

  async function handleUploadExamExcel(file: File) {
    if (!selectedExamId) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("examId", selectedExamId);
    const res = await fetch(`/api/classes/${classId}/exams/excel`, { method: "POST", body: fd });
    const data = await res.json();
    if (res.ok) {
      showToast(`Đã nạp bảng điểm từ Excel cho ${data.updatedCount} học sinh!`);
      loadExams();
    } else {
      alert(data.error || "Upload bảng điểm thất bại");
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

  const activeExam = exams.find((e) => e.id === selectedExamId) || null;
  const activeStructure = activeExam?.template
    ? parseTemplateStructure(activeExam.template.structureJson)
    : null;

  // Chuẩn bị danh sách học sinh của bảng điểm thi + sắp xếp (học sinh vắng/không điểm luôn ở cuối!)
  const activeStudents = cls.students.filter((s) => s.status === "ACTIVE");
  const sortedExamStudents = [...activeStudents].sort((a, b) => {
    if (examSort === "default") return 0;
    const da = scoreDraft[a.student.id];
    const db = scoreDraft[b.student.id];
    const getVal = (d: typeof da) => {
      if (!d || d.isAbsent) return null;
      if (activeStructure) {
        const nums: Record<string, number | null> = {};
        for (const [k, v] of Object.entries(d.details || {})) {
          nums[k] = v !== "" ? Number(v.replace(",", ".")) : null;
        }
        const c = computeScoreFromDetails(activeStructure, nums);
        return c.hasAny ? c.total : null;
      }
      return d.score !== "" ? Number(d.score) : null;
    };
    const va = getVal(da);
    const vb = getVal(db);
    if (va !== null && vb === null) return -1;
    if (va === null && vb !== null) return 1;
    if (va !== null && vb !== null) return vb - va;
    return a.student.fullName.localeCompare(b.student.fullName, "vi");
  });

  // Tính TBC & Tỷ lệ (%) live trên màn hình cho bảng điểm chi tiết
  const examStats = (() => {
    let validCount = 0;
    let totalSum = 0;
    const secSums: Record<string, number> = {};
    const qSums: Record<string, number> = {};

    for (const en of activeStudents) {
      const d = scoreDraft[en.student.id];
      if (!d || d.isAbsent) continue;
      if (activeStructure) {
        const nums: Record<string, number | null> = {};
        for (const [k, v] of Object.entries(d.details || {})) {
          nums[k] = v !== "" ? Number(v.replace(",", ".")) : null;
        }
        const c = computeScoreFromDetails(activeStructure, nums);
        if (!c.hasAny) continue;
        validCount++;
        totalSum += c.total;
        for (const sec of activeStructure.sections) {
          secSums[sec.key] = (secSums[sec.key] || 0) + (c.bySection[sec.key] || 0);
          for (const q of sec.questions) {
            qSums[q.key] = (qSums[q.key] || 0) + (nums[q.key] || 0);
          }
        }
      } else if (d.score !== "") {
        validCount++;
        totalSum += Number(d.score);
      }
    }
    return { validCount, totalSum, secSums, qSums };
  })();

  const teacherDisplay =
    cls.teachers.length > 0
      ? cls.teachers
          .map((t) => `${t.teacher.fullName}${t.dayLabel ? ` (Thứ ${t.dayLabel})` : ""}`)
          .join(" • ")
      : cls.rawTeachers || "Chưa gán";
  const taDisplay =
    cls.tas.map((t) => `${t.ta.fullName}${t.ta.phone ? ` (${t.ta.phone})` : ""}`).join(", ") ||
    "Chưa có Trợ giảng";

  const activeCampaign = campaigns.find((c) => c.id === selectedCampaignId);
  const calledCount = activeStudents.filter((s) => callDraft[s.student.id]?.isCalled).length;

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
              </div>
              <div>
                <strong>Giáo viên:</strong> {teacherDisplay}
              </div>
              <div>
                <strong>Trợ giảng:</strong> {taDisplay}
              </div>
              {cls.substitutes && cls.substitutes.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <strong className="text-purple-800">TG đi thay tạm thời:</strong>
                  {cls.substitutes.map((s) => (
                    <span
                      key={s.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 border border-purple-200 text-purple-800 text-xs font-semibold"
                    >
                      {s.substituteTa.fullName} ({s.sessionCount} buổi:{" "}
                      {new Date(s.startDate).toLocaleDateString("vi-VN")} –{" "}
                      {new Date(s.endDate).toLocaleDateString("vi-VN")})
                      {canManageSubstitutes && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSubstitute(s.id)}
                          className="text-purple-500 hover:text-red-600 ml-0.5"
                          title="Hủy phân công đi thay"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex gap-2 flex-wrap">
            {canManageSubstitutes && (
              <button
                type="button"
                onClick={openAddSubModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700"
              >
                <UserPlus className="w-4 h-4" /> Thêm TG đi thay
              </button>
            )}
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

        {/* 5 Tabs */}
        <div className="flex gap-1.5 mt-4 pt-3 border-t border-slate-100 overflow-x-auto">
          {[
            { id: "attendance", label: "Điểm danh & BTVN" },
            { id: "parent_calls", label: `Gọi PH hàng tháng (${campaigns.length})` },
            { id: "exams", label: `Điểm thi (${exams.length})` },
            { id: "students", label: `Học sinh (${cls.students.length})` },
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

      {/* ==================== TAB 1: ĐIỂM DANH, BTVN ĐẾM SỐ BÀI & GỌI PH VẮNG/TRỄ ==================== */}
      {tab === "attendance" && (
        <div className="space-y-3 pb-16">
          {/* Banner phân quyền & Khung kiểm tra tiến độ buổi học */}
          {perms.isReadOnly && (
            <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-sky-900 text-xs sm:text-sm flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
              <div>
                <strong>Chế độ kiểm tra tiến độ (Phòng Giáo vụ / Tổ Quản lý):</strong> Bạn có thể xem toàn bộ trạng thái điểm danh, chấm công, BTVN, điểm thi và gọi PH của lớp, nhưng không trực tiếp nhập thay Trợ giảng.
              </div>
            </div>
          )}

          {user.role === "CONSULTANT" && (
            <div
              className={`p-3.5 rounded-2xl border text-xs sm:text-sm flex items-start gap-2 ${
                perms.canEditAttendance
                  ? "bg-amber-50 border-amber-300 text-amber-950"
                  : "bg-slate-50 border-slate-200 text-slate-700"
              }`}
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <div>
                {perms.canEditAttendance ? (
                  <>
                    <strong>Tư vấn điểm danh thay (TG vắng / lớp chưa có TG):</strong> Bạn được phép tích điểm danh học sinh và bấm Lưu. Phần nhập BTVN &amp; gọi PH vẫn được khóa.
                  </>
                ) : (
                  <>
                    <strong>Chế độ theo dõi (Tư vấn):</strong> Lớp có Trợ giảng đang trực ngày {selectedDate}. Nếu TG vắng hôm nay, hãy chấm công TG vắng tại mục{" "}
                    <Link href="/timesheet" className="underline font-bold text-orange-700">
                      Chấm công
                    </Link>{" "}
                    để mở quyền điểm danh học sinh thay.
                  </>
                )}
              </div>
            </div>
          )}

          {dayProgress && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="bg-white rounded-2xl p-3 border border-slate-200">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">
                  1. Chấm công TG ({selectedDate})
                </div>
                {dayProgress.taTimesheets.length > 0 ? (
                  <div className="mt-1 space-y-1">
                    {dayProgress.taTimesheets.map((ts) => (
                      <div key={ts.id} className="text-xs font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
                        <span>{ts.taName}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] ${
                            ts.status === "PRESENT"
                              ? "bg-emerald-100 text-emerald-800"
                              : ts.status === "LATE"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {ts.status === "PRESENT"
                            ? "Đi làm"
                            : ts.status === "LATE"
                            ? "Đi trễ"
                            : ts.status === "ABSENT_EXCUSED"
                            ? "Vắng CP"
                            : "Vắng KP"}
                        </span>
                        {ts.isSubstitute && (
                          <span className="px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px]">
                            Đi thay
                          </span>
                        )}
                        {ts.isLockedByConsultant && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-red-700">
                            <Lock className="w-3 h-3" /> Đã khóa
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-1 text-xs font-semibold text-amber-700">Chưa chấm công hôm nay</div>
                )}
              </div>

              <div className="bg-white rounded-2xl p-3 border border-slate-200">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">
                  2. Điểm danh học sinh
                </div>
                <div className="mt-1 text-xs font-bold">
                  {dayProgress.attendanceDone ? (
                    <span className="text-emerald-700">
                      Đã điểm danh ({dayProgress.attendanceCount}/{dayProgress.activeStudentsCount} HS)
                    </span>
                  ) : (
                    <span className="text-amber-700">Chưa điểm danh buổi này</span>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-2xl p-3 border border-slate-200">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">
                  3. Chấm BTVN buổi học
                </div>
                <div className="mt-1 text-xs font-bold">
                  {dayProgress.homeworkDone ? (
                    <span className="text-emerald-700">
                      Đã chấm (Giao {dayProgress.homeworkTotal ?? "-"} bài • {dayProgress.homeworkGradedCount} HS)
                    </span>
                  ) : (
                    <span className="text-amber-700">Chưa chấm BTVN buổi này</span>
                  )}
                </div>
              </div>
            </div>
          )}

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
                />
              </div>

              {sessionSaved ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
                  <Edit3 className="w-3.5 h-3.5" /> Đã lưu • Có thể cập nhật lại
                </span>
              ) : (
                <span className="text-xs font-medium text-amber-700 bg-amber-50 px-3 py-1 rounded-full">
                  Chưa lưu buổi này — tích chọn và bấm Lưu
                </span>
              )}
            </div>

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
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50"
                    }`}
                  >
                    {ws.label}
                  </button>
                ))}
              </div>
            )}

            {/* Ô nhập duy nhất TỔNG SỐ BÀI TẬP CHO CẢ LỚP */}
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                disabled={!perms.canEditHomework}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Nội dung buổi học..."
                className="flex-1 px-3 py-2 border border-slate-300 rounded-xl text-sm disabled:bg-slate-50 disabled:text-slate-500"
              />
              <div className="flex items-center gap-2 bg-orange-50 border border-orange-200 px-3 py-1.5 rounded-xl">
                <span className="text-xs font-bold text-orange-900 whitespace-nowrap">
                  Tổng số BTVN giao cả lớp:
                </span>
                <input
                  type="number"
                  min={0}
                  max={200}
                  disabled={!perms.canEditHomework}
                  value={homeworkTotal}
                  onChange={(e) => setHomeworkTotal(e.target.value)}
                  placeholder="VD: 10"
                  className="w-20 px-2 py-1 border border-orange-300 rounded-lg text-sm font-bold text-center bg-white disabled:bg-slate-100 disabled:text-slate-500"
                />
                <span className="text-xs text-orange-800">bài</span>
              </div>
              {perms.canEditAttendance && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={setAllPresent}
                    className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100 whitespace-nowrap"
                  >
                    Tất cả có mặt
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveAttendance}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-xs sm:text-sm font-semibold hover:bg-orange-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Save className="w-4 h-4" />{" "}
                    {saving
                      ? "Đang lưu..."
                      : perms.canEditHomework
                      ? "Lưu điểm danh"
                      : "Lưu điểm danh thay"}
                  </button>
                </div>
              )}
            </div>
          </div>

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

          <div className="space-y-2.5">
            {activeRows.map((r, idx) => {
              const isAbsent =
                r.attendanceStatus === "ABSENT_EXCUSED" ||
                r.attendanceStatus === "ABSENT_UNEXCUSED";
              const needsParentContact = isAbsent || r.attendanceStatus === "LATE";

              return (
                <div key={r.studentId} className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={`/students/${r.studentId}`}
                          className="font-bold text-sm sm:text-base text-slate-900 hover:text-orange-600 hover:underline"
                        >
                          {idx + 1}. {r.fullName}
                        </Link>
                        {r.cumHomeworkTotal > 0 && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                            Tích lũy BTVN: {r.cumHomeworkDone}/{r.cumHomeworkTotal} bài (
                            {Math.round((r.cumHomeworkDone / r.cumHomeworkTotal) * 100)}%)
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        Mã HS: {r.studentCode}
                        {r.contactPhone ? ` • PH: ${r.contactName || ""} (${r.contactPhone})` : ""}
                        {r.secondaryPhone ? ` • SĐT khác: ${r.secondaryPhone}` : ""}
                      </div>
                    </div>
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
                        disabled={!perms.canEditAttendance}
                        onClick={() =>
                          updateRow(r.studentId, {
                            attendanceStatus: btn.val as AttendanceRow["attendanceStatus"],
                            lateMinutes: btn.val === "LATE" ? r.lateMinutes || 10 : null,
                          })
                        }
                        className={`py-2 px-1 rounded-xl text-xs font-semibold border transition disabled:opacity-70 disabled:cursor-default ${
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

                  {/* Khối LIÊN HỆ PHỤ HUYNH trao đổi lý do vắng/trễ */}
                  {needsParentContact && (
                    <div className="mt-2.5 p-2.5 rounded-xl bg-red-50/70 border border-red-200 space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-bold text-red-800 flex items-center gap-1">
                          <PhoneCall className="w-3.5 h-3.5" /> Liên hệ Phụ huynh (Vắng/Trễ):
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {r.contactPhone && (
                            <a
                              href={`tel:${r.contactPhone}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-700 text-[11px] font-semibold hover:bg-red-50"
                            >
                              <Phone className="w-3 h-3" /> Gọi {r.contactName || "PH chính"} ({r.contactPhone})
                            </a>
                          )}
                          {r.secondaryPhone && (
                            <a
                              href={`tel:${r.secondaryPhone.replace(/[^\d]/g, "")}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-700 text-[11px] font-semibold hover:bg-red-50"
                            >
                              <Phone className="w-3 h-3" /> Gọi {r.secondaryPhone}
                            </a>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          disabled={!perms.canEditHomework}
                          value={r.contactedParent}
                          onChange={(e) => updateRow(r.studentId, { contactedParent: e.target.value })}
                          className="px-2.5 py-1.5 border border-red-200 rounded-lg text-xs bg-white font-medium disabled:bg-slate-100 disabled:text-slate-500"
                        >
                          <option value="">-- Đã gọi cho ai? --</option>
                          <option value={`PH chính (${r.contactName || r.contactPhone || "Chính"})`}>
                            PH chính ({r.contactName || "Chính"})
                          </option>
                          {r.secondaryPhone && (
                            <option value={`SĐT phụ (${r.secondaryPhone})`}>
                              SĐT phụ ({r.secondaryPhone})
                            </option>
                          )}
                          <option value="Ba">Ba</option>
                          <option value="Mẹ">Mẹ</option>
                          <option value="Chưa liên hệ được">Chưa liên hệ được</option>
                        </select>
                        <input
                          disabled={!perms.canEditHomework}
                          value={r.contactReason}
                          onChange={(e) => updateRow(r.studentId, { contactReason: e.target.value })}
                          placeholder="Cập nhật lý do vắng/trễ sau khi trao đổi PH..."
                          className="sm:col-span-2 px-2.5 py-1.5 border border-red-200 rounded-lg text-xs bg-white disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Chấm BTVN theo số lượng bài (tự bỏ qua khi HS vắng!) */}
                  <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2">
                    {isAbsent ? (
                      <span className="text-xs text-slate-400 italic">
                        Học sinh vắng buổi này — tự động bỏ qua không cộng vào tổng BTVN.
                      </span>
                    ) : (
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-slate-600">BTVN đã làm:</span>
                        <input
                          type="number"
                          min={0}
                          max={homeworkTotal ? Number(homeworkTotal) : 200}
                          disabled={!perms.canEditHomework}
                          value={r.completedCount ?? ""}
                          onChange={(e) =>
                            updateRow(r.studentId, {
                              completedCount: e.target.value !== "" ? Number(e.target.value) : null,
                            })
                          }
                          placeholder="Số bài"
                          className="w-20 px-2 py-1 border border-orange-300 rounded-lg text-xs font-bold text-center disabled:bg-slate-100 disabled:text-slate-500"
                        />
                        {homeworkTotal && (
                          <span className="text-xs font-semibold text-slate-500">/ {homeworkTotal} bài</span>
                        )}
                      </div>
                    )}
                    <input
                      disabled={!perms.canEditAttendance}
                      value={r.attendanceNote}
                      onChange={(e) => updateRow(r.studentId, { attendanceNote: e.target.value })}
                      placeholder="Ghi chú buổi học..."
                      className="flex-1 px-2.5 py-1 border border-slate-200 rounded-lg text-xs disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: GỌI PHỤ HUYNH HÀNG THÁNG ==================== */}
      {tab === "parent_calls" && (
        <div className="space-y-4">
          {campaigns.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-slate-200">
              Chưa có đợt nhiệm vụ &quot;Gọi Phụ huynh hàng tháng&quot; nào từ Phòng Giáo vụ.
              <div className="text-xs text-slate-400 mt-1">
                (Phòng Giáo vụ có thể tạo tại mục <strong>Nhiệm vụ &amp; Cảnh báo → Giao nhiệm vụ → Loại: Gọi Phụ huynh hàng tháng</strong>)
              </div>
            </div>
          ) : (
            <>
              <div className="bg-white rounded-2xl p-4 border border-orange-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <select
                    value={selectedCampaignId}
                    onChange={(e) => setSelectedCampaignId(e.target.value)}
                    className="px-3 py-2 border border-orange-300 rounded-xl text-sm font-bold bg-white"
                  >
                    {campaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} (Hạn: {new Date(c.dueAt).toLocaleDateString("vi-VN")})
                      </option>
                    ))}
                  </select>
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
                    Đã gọi: {calledCount} / {activeStudents.length} HS
                  </span>
                </div>
                {perms.canEditParentCalls ? (
                  <button
                    disabled={saving}
                    onClick={handleSaveParentCalls}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700"
                  >
                    <Save className="w-4 h-4" /> {saving ? "Đang lưu..." : "Lưu báo cáo gọi PH"}
                  </button>
                ) : (
                  <span className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600">
                    Chế độ chỉ xem tiến độ gọi PH
                  </span>
                )}
              </div>

              {activeCampaign?.note && (
                <div className="text-xs bg-orange-50 border border-orange-200 text-orange-900 px-4 py-2.5 rounded-xl">
                  <strong>Yêu cầu từ Phòng Giáo vụ:</strong> {activeCampaign.note}
                </div>
              )}

              <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
                {activeStudents.map((en, idx) => {
                  const d = callDraft[en.student.id] || {
                    isCalled: false,
                    contactTarget: "",
                    summary: "",
                  };
                  return (
                    <div key={en.student.id} className="p-3.5 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            disabled={!perms.canEditParentCalls}
                            checked={d.isCalled}
                            onChange={(e) =>
                              setCallDraft((prev) => ({
                                ...prev,
                                [en.student.id]: { ...d, isCalled: e.target.checked },
                              }))
                            }
                            className="w-4 h-4 accent-emerald-600 disabled:opacity-60"
                          />
                          <div>
                            <div className="font-bold text-sm text-slate-900">
                              {idx + 1}. {en.student.fullName}{" "}
                              <span className="font-mono text-xs text-slate-400">
                                ({en.student.studentCode})
                              </span>
                            </div>
                            <div className="text-xs text-slate-500">
                              {en.student.contactName || "PH chính"}: {en.student.contactPhone || "-"}
                              {en.student.secondaryPhone ? ` • ${en.student.secondaryPhone}` : ""}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          {en.student.contactPhone && (
                            <a
                              href={`tel:${en.student.contactPhone}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 text-orange-700 text-xs font-semibold hover:bg-orange-100"
                            >
                              <Phone className="w-3 h-3" /> Gọi PH chính
                            </a>
                          )}
                          {en.student.secondaryPhone && (
                            <a
                              href={`tel:${en.student.secondaryPhone.replace(/[^\d]/g, "")}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
                            >
                              <Phone className="w-3 h-3" /> {en.student.secondaryPhone}
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pl-6">
                        <input
                          disabled={!perms.canEditParentCalls}
                          value={d.contactTarget}
                          onChange={(e) =>
                            setCallDraft((prev) => ({
                              ...prev,
                              [en.student.id]: { ...d, contactTarget: e.target.value },
                            }))
                          }
                          placeholder="Người nghe máy (Ba / Mẹ)..."
                          className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs disabled:bg-slate-50 disabled:text-slate-500"
                        />
                        <input
                          disabled={!perms.canEditParentCalls}
                          value={d.summary}
                          onChange={(e) =>
                            setCallDraft((prev) => ({
                              ...prev,
                              [en.student.id]: { ...d, summary: e.target.value },
                            }))
                          }
                          placeholder="Nội dung báo cáo tình hình học tập & phản hồi của PH..."
                          className="sm:col-span-2 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs disabled:bg-slate-50 disabled:text-slate-500"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================== TAB 3: ĐIỂM THI THƯỜNG XUYÊN & HỌC KỲ THEO 4 BIỂU MẪU ==================== */}
      {tab === "exams" && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateExam}
            className="bg-white rounded-2xl p-4 border border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-2.5"
          >
            <input
              required
              value={newExamTitle}
              onChange={(e) => setNewExamTitle(e.target.value)}
              placeholder="Tên bài kiểm tra / đợt thi..."
              className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
            <select
              value={newExamTemplateId}
              onChange={(e) => setNewExamTemplateId(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
            >
              <option value="">Thường xuyên (1 cột điểm)</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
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
              <Plus className="w-4 h-4" /> Tạo đợt thi
            </button>
          </form>

          {activeExam && (
            <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-4">
              {/* Header tự động điền TITAN EDUCATION */}
              <div className="p-3.5 rounded-xl bg-orange-50/60 border border-orange-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-0.5 text-xs">
                  <div className="font-extrabold text-orange-700 text-sm">
                    TITAN EDUCATION — BẢNG ĐIỂM CHI TIẾT
                  </div>
                  <div>
                    <strong>Lớp:</strong> {cls.classCode} • <strong>Giáo viên:</strong> {teacherDisplay} •{" "}
                    <strong>Trợ giảng:</strong> {taDisplay}
                  </div>
                  {activeExam.template && (
                    <div className="text-orange-800 font-semibold">
                      Biểu mẫu áp dụng: {activeExam.template.name} ({activeExam.template.code})
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={selectedExamId}
                    onChange={(e) => setSelectedExamId(e.target.value)}
                    className="px-3 py-1.5 border border-orange-300 rounded-xl text-xs font-bold bg-white"
                  >
                    {exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title} ({new Date(ex.examDate).toLocaleDateString("vi-VN")})
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setExamSort((s) => (s === "default" ? "score_desc" : "default"))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    {examSort === "default" ? "Sắp xếp: Danh sách lớp" : "Sắp xếp: Tổng điểm giảm dần"}
                  </button>

                  <a
                    href={`/api/classes/${cls.id}/exams/excel?examId=${activeExam.id}&sort=${examSort}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100"
                  >
                    <Download className="w-3.5 h-3.5" /> Tải mẫu Excel
                  </a>

                  <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-50 text-sky-800 border border-sky-200 text-xs font-semibold hover:bg-sky-100 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Upload Excel
                    <input
                      type="file"
                      accept=".xlsx"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadExamExcel(f);
                        e.target.value = "";
                      }}
                    />
                  </label>

                  <button
                    onClick={handleSaveScores}
                    disabled={saving}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700"
                  >
                    <Save className="w-3.5 h-3.5" /> {saving ? "Đang lưu..." : "Lưu điểm"}
                  </button>
                </div>
              </div>

              {/* Bảng nhập điểm: Chi tiết theo mẫu HOẶC Thường xuyên 1 cột */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                {activeStructure ? (
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="bg-emerald-50 text-slate-800 border-b border-slate-200">
                        <th rowSpan={2} className="px-2 py-2 border-r border-slate-200 text-center">STT</th>
                        <th rowSpan={2} className="px-2 py-2 border-r border-slate-200 min-w-[140px]">Họ tên HS / Mã HS</th>
                        <th rowSpan={2} className="px-2 py-2 border-r border-slate-200 text-center">Vắng</th>
                        <th className="px-2 py-1.5 border-r border-slate-200 text-center bg-emerald-100">Tổng</th>
                        {activeStructure.sections.length > 1 &&
                          activeStructure.sections.map((sec) => (
                            <th key={`sum_${sec.key}`} className="px-2 py-1.5 border-r border-slate-200 text-center bg-emerald-100/70">
                              {sec.summaryLabel}
                            </th>
                          ))}
                        {activeStructure.sections.map((sec) => (
                          <th
                            key={sec.key}
                            colSpan={sec.questions.length}
                            className={`px-2 py-1.5 border-r border-slate-200 text-center font-bold ${
                              sec.color === "pink"
                                ? "bg-pink-100 text-pink-900"
                                : sec.color === "amber"
                                ? "bg-amber-100 text-amber-900"
                                : sec.color === "sky"
                                ? "bg-sky-100 text-sky-900"
                                : "bg-orange-100 text-orange-900"
                            }`}
                          >
                            {sec.label}
                          </th>
                        ))}
                      </tr>
                      <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 text-center font-bold">
                        <th className="px-2 py-1 border-r border-slate-200">{activeStructure.maxScore}</th>
                        {activeStructure.sections.length > 1 &&
                          activeStructure.sections.map((sec) => (
                            <th key={`max_${sec.key}`} className="px-2 py-1 border-r border-slate-200">
                              {computeSectionMax(sec)}
                            </th>
                          ))}
                        {activeStructure.sections.flatMap((sec) =>
                          sec.questions.map((q) => (
                            <th key={q.key} className="px-1 py-1 border-r border-slate-200 min-w-[44px]">
                              <div>{q.label}</div>
                              <div className="text-[10px] font-normal text-slate-500">{q.maxScore}</div>
                            </th>
                          ))
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedExamStudents.map((en, idx) => {
                        const d = scoreDraft[en.student.id] || {
                          score: "",
                          isAbsent: false,
                          note: "",
                          details: {},
                        };
                        const nums: Record<string, number | null> = {};
                        for (const [k, v] of Object.entries(d.details || {})) {
                          nums[k] = v !== "" ? Number(v.replace(",", ".")) : null;
                        }
                        const calc = computeScoreFromDetails(activeStructure, nums);
                        const hasScore = !d.isAbsent && calc.hasAny;

                        return (
                          <tr key={en.student.id} className={d.isAbsent ? "bg-slate-50 text-slate-400" : ""}>
                            <td className="px-2 py-1.5 border-r border-slate-100 text-center">{idx + 1}</td>
                            <td className="px-2 py-1.5 border-r border-slate-100">
                              <div className="font-semibold text-slate-900">{en.student.fullName}</div>
                              <div className="text-[10px] font-mono text-slate-400">{en.student.studentCode}</div>
                            </td>
                            <td className="px-2 py-1.5 border-r border-slate-100 text-center">
                              <input
                                type="checkbox"
                                checked={d.isAbsent}
                                onChange={(e) =>
                                  setScoreDraft((prev) => ({
                                    ...prev,
                                    [en.student.id]: { ...d, isAbsent: e.target.checked },
                                  }))
                                }
                              />
                            </td>
                            <td className="px-2 py-1.5 border-r border-slate-100 text-center font-extrabold text-orange-700 bg-orange-50/30">
                              {d.isAbsent ? "Vắng" : hasScore ? calc.total : "-"}
                            </td>
                            {activeStructure.sections.length > 1 &&
                              activeStructure.sections.map((sec) => (
                                <td key={`sv_${sec.key}`} className="px-2 py-1.5 border-r border-slate-100 text-center font-semibold">
                                  {d.isAbsent ? "-" : hasScore ? calc.bySection[sec.key] : "-"}
                                </td>
                              ))}
                            {activeStructure.sections.flatMap((sec) =>
                              sec.questions.map((q) => (
                                <td key={q.key} className="p-0.5 border-r border-slate-100 text-center">
                                  <input
                                    type="number"
                                    step="0.25"
                                    min="0"
                                    max={q.maxScore}
                                    disabled={d.isAbsent}
                                    value={d.details?.[q.key] ?? ""}
                                    onChange={(e) =>
                                      setScoreDraft((prev) => ({
                                        ...prev,
                                        [en.student.id]: {
                                          ...d,
                                          details: { ...(d.details || {}), [q.key]: e.target.value },
                                        },
                                      }))
                                    }
                                    className="w-11 px-1 py-1 text-center border border-slate-200 rounded text-xs focus:border-orange-500 outline-none"
                                  />
                                </td>
                              ))
                            )}
                          </tr>
                        );
                      })}

                      {/* Dòng TBC & TỶ LỆ (%) tự động tính (bỏ qua HS vắng/chưa có điểm) */}
                      <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300 text-center">
                        <td colSpan={3} className="px-2 py-2 border-r border-slate-200">
                          TBC ({examStats.validCount} HS có điểm)
                        </td>
                        <td className="px-2 py-2 border-r border-slate-200 text-orange-700">
                          {examStats.validCount > 0
                            ? (examStats.totalSum / examStats.validCount).toFixed(2)
                            : 0}
                        </td>
                        {activeStructure.sections.length > 1 &&
                          activeStructure.sections.map((sec) => (
                            <td key={`tbc_${sec.key}`} className="px-2 py-2 border-r border-slate-200">
                              {examStats.validCount > 0
                                ? ((examStats.secSums[sec.key] || 0) / examStats.validCount).toFixed(2)
                                : 0}
                            </td>
                          ))}
                        {activeStructure.sections.flatMap((sec) =>
                          sec.questions.map((q) => (
                            <td key={`tbc_${q.key}`} className="px-1 py-2 border-r border-slate-200">
                              {examStats.validCount > 0
                                ? ((examStats.qSums[q.key] || 0) / examStats.validCount).toFixed(2)
                                : 0}
                            </td>
                          ))
                        )}
                      </tr>
                      <tr className="bg-slate-50 font-bold text-slate-700 text-center">
                        <td colSpan={3} className="px-2 py-1.5 border-r border-slate-200">
                          TỶ LỆ (%)
                        </td>
                        <td className="px-2 py-1.5 border-r border-slate-200 bg-slate-200/60" />
                        {activeStructure.sections.length > 1 &&
                          activeStructure.sections.map((sec) => {
                            const max = computeSectionMax(sec);
                            const avg =
                              examStats.validCount > 0
                                ? (examStats.secSums[sec.key] || 0) / examStats.validCount
                                : 0;
                            return (
                              <td key={`pct_${sec.key}`} className="px-2 py-1.5 border-r border-slate-200">
                                {max > 0 ? `${Math.round((avg / max) * 100)}%` : "0%"}
                              </td>
                            );
                          })}
                        {activeStructure.sections.flatMap((sec) =>
                          sec.questions.map((q) => {
                            const avg =
                              examStats.validCount > 0
                                ? (examStats.qSums[q.key] || 0) / examStats.validCount
                                : 0;
                            return (
                              <td key={`pct_${q.key}`} className="px-1 py-1.5 border-r border-slate-200">
                                {q.maxScore > 0 ? `${Math.round((avg / q.maxScore) * 100)}%` : "0%"}
                              </td>
                            );
                          })
                        )}
                      </tr>
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs text-slate-600 uppercase">
                      <tr>
                        <th className="px-3 py-2.5 w-12">STT</th>
                        <th className="px-3 py-2.5">Mã HS</th>
                        <th className="px-3 py-2.5">Họ tên</th>
                        <th className="px-3 py-2.5 w-28">Điểm (/10)</th>
                        <th className="px-3 py-2.5 w-24">Vắng thi</th>
                        <th className="px-3 py-2.5">Nhận xét</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedExamStudents.map((en, idx) => {
                        const d = scoreDraft[en.student.id] || {
                          score: "",
                          isAbsent: false,
                          note: "",
                          details: {},
                        };
                        return (
                          <tr key={en.id}>
                            <td className="px-3 py-2 text-xs text-slate-500">{idx + 1}</td>
                            <td className="px-3 py-2 font-mono text-xs">{en.student.studentCode}</td>
                            <td className="px-3 py-2 font-semibold">
                              <Link
                                href={`/students/${en.student.id}`}
                                className="hover:text-orange-600 hover:underline"
                              >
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
                      <tr className="bg-slate-100 font-bold text-sm">
                        <td colSpan={3} className="px-3 py-2 text-right">
                          Điểm trung bình lớp ({examStats.validCount} HS có điểm):
                        </td>
                        <td className="px-3 py-2 text-orange-700">
                          {examStats.validCount > 0
                            ? (examStats.totalSum / examStats.validCount).toFixed(2)
                            : 0}
                        </td>
                        <td colSpan={2} />
                      </tr>
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: DANH SÁCH HỌC SINH ==================== */}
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
                        {en.student.secondaryPhone && (
                          <div className="text-slate-400">{en.student.secondaryPhone}</div>
                        )}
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

      {/* ==================== TAB 5: LỊCH SỬ BUỔI HỌC ==================== */}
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
                  {s.homeworkTotal ? (
                    <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">
                      BTVN: {s.homeworkTotal} bài
                    </span>
                  ) : null}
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
      {/* Modal Thêm Trợ giảng đi thay tạm thời */}
      {showAddSub && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-purple-600" /> Thêm Trợ giảng đi thay tạm thời
              </h3>
              <button onClick={() => setShowAddSub(false)} className="text-slate-400 hover:text-slate-700">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddSubstitute} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tìm &amp; chọn Trợ giảng đi thay
                </label>
                <input
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  placeholder="Gõ tên hoặc SĐT Trợ giảng..."
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs mb-1.5"
                />
                <select
                  required
                  value={subForm.substituteTaId}
                  onChange={(e) => setSubForm({ ...subForm, substituteTaId: e.target.value })}
                  className="w-full px-3 py-2 border border-purple-300 rounded-xl text-sm bg-white"
                >
                  <option value="">-- Chọn Trợ giảng --</option>
                  {allTAs
                    .filter(
                      (t) =>
                        !subSearch.trim() ||
                        t.fullName.toLowerCase().includes(subSearch.toLowerCase()) ||
                        (t.phone || "").includes(subSearch)
                    )
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName} {t.phone ? `(${t.phone})` : ""}
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Từ ngày</label>
                  <input
                    type="date"
                    required
                    value={subForm.startDate}
                    onChange={(e) => setSubForm({ ...subForm, startDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Số buổi đi thay</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    required
                    value={subForm.sessionCount}
                    onChange={(e) => setSubForm({ ...subForm, sessionCount: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-bold text-center"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Ghi chú phân công</label>
                <input
                  value={subForm.note}
                  onChange={(e) => setSubForm({ ...subForm, note: e.target.value })}
                  placeholder="VD: Trực thay TG chính nghỉ phép 2 buổi..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <p className="text-[11px] text-slate-500 bg-purple-50 p-2.5 rounded-xl">
                Lớp sẽ tự động hiện trong danh sách lớp, TKB và bảng chấm công của TG đi thay. Khi TG này chấm công, ngày công sẽ tự cộng vào bảng công cuối tháng của họ.
              </p>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-purple-600 text-white font-semibold text-sm hover:bg-purple-700 flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> Xác nhận phân công đi thay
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
