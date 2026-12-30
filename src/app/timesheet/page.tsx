"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import AppShell, { AuthUser } from "@/components/AppShell";
import {
  ClipboardCheck,
  Lock,
  Unlock,
  Save,
  FileSpreadsheet,
  AlertTriangle,
  Settings,
  UserCheck,
  Users,
} from "lucide-react";

interface TimesheetClass {
  id: string;
  classCode: string;
  timeRange: string | null;
  daysOfWeek: string | null;
  campus: { id: string; name: string; code: string };
  subject: { name: string };
  teachers: Array<{ teacher: { id: string; fullName: string } }>;
  tas: Array<{ ta: { id: string; fullName: string; phone: string | null } }>;
  substitutes?: Array<{
    id: string;
    substituteTa: { id: string; fullName: string; phone: string | null };
  }>;
  _count?: { students: number };
}

interface DayEntry {
  id: string;
  classId: string;
  personType: "TA" | "TEACHER";
  userId: string | null;
  teacherId: string | null;
  status: "PRESENT" | "LATE" | "ABSENT_EXCUSED" | "ABSENT_UNEXCUSED";
  isSubstitute?: boolean;
  substituteName: string | null;
  studentCountSnapshot?: number | null;
  isLockedByConsultant?: boolean;
  lockedBy?: { fullName: string } | null;
  note: string | null;
}

interface TAReportRow {
  ta: { id: string; fullName: string; email: string; phone: string | null };
  totalShifts: number;
  present: number;
  late: number;
  absentExcused: number;
  absentUnexcused: number;
  absentTotal: number;
  overallAbsencePct: number;
  exceedsOverallThreshold: boolean;
  classesBreakdown: Array<{
    classCode: string;
    campusName: string;
    total: number;
    absent: number;
    late: number;
    absencePct: number;
    exceedsClassThreshold: boolean;
  }>;
}

function TimesheetContent({ user }: { user: AuthUser }) {
  const isTA = user.role === "TA";
  const isAdminOrAcademic = user.role === "ADMIN" || user.role === "ACADEMIC_AFFAIRS";
  const canLockDailyEntry =
    user.role === "CONSULTANT" || user.role === "ADMIN" || user.role === "ACADEMIC_AFFAIRS";

  const [tab, setTab] = useState<"daily" | "report">("daily");
  const [dateStr, setDateStr] = useState(new Date().toISOString().slice(0, 10));
  const [monthKey, setMonthKey] = useState(new Date().toISOString().slice(0, 7));
  const [onlyScheduled, setOnlyScheduled] = useState(true);
  const [campuses, setCampuses] = useState<Array<{ id: string; name: string }>>([]);
  const [campusId, setCampusId] = useState("");

  const [isLocked, setIsLocked] = useState(false);
  const [thresholds, setThresholds] = useState({ maxOverallPct: 10, maxClassPct: 15 });
  const [thresholdDraft, setThresholdDraft] = useState({ maxOverallPct: 10, maxClassPct: 15 });
  const [classes, setClasses] = useState<TimesheetClass[]>([]);
  const [taReport, setTaReport] = useState<TAReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  // Draft cho từng dòng (key = `${classId}_${personType}_${personId}`)
  const [draft, setDraft] = useState<
    Record<
      string,
      {
        entryId?: string | null;
        classId: string;
        personType: "TA" | "TEACHER";
        userId?: string | null;
        teacherId?: string | null;
        status: DayEntry["status"];
        substituteName: string;
        isSubstitute?: boolean;
        studentCountSnapshot?: number | null;
        isLockedByConsultant?: boolean;
        lockedByName?: string | null;
        lockByConsultant?: boolean;
        note: string;
      }
    >
  >({});

  const notify = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 3200);
  };

  useEffect(() => {
    fetch("/api/meta")
      .then((r) => r.json())
      .then((d) => setCampuses(d.campuses || []));
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    const activeMonth = tab === "daily" ? dateStr.slice(0, 7) : monthKey;
    const qs = new URLSearchParams({
      date: dateStr,
      month: activeMonth,
      onlyScheduled: String(onlyScheduled),
      ...(campusId ? { campusId } : {}),
    });
    const res = await fetch(`/api/timesheet?${qs.toString()}`);
    const data = await res.json();
    setIsLocked(Boolean(data.isLocked));
    if (data.thresholds) {
      setThresholds(data.thresholds);
      setThresholdDraft(data.thresholds);
    }
    const clsList: TimesheetClass[] = data.classes || [];
    const entries: DayEntry[] = data.dayEntries || [];
    setClasses(clsList);
    setTaReport(data.taReport || []);

    // Xây dựng draft ban đầu
    const nextDraft: typeof draft = {};
    for (const cls of clsList) {
      if (!isTA) {
        // Giáo viên chính của lớp
        const primaryTeacher = cls.teachers[0]?.teacher;
        const tId = primaryTeacher?.id || "PRIMARY";
        const keyT = `${cls.id}_TEACHER_${tId}`;
        const existingT = entries.find(
          (e) => e.classId === cls.id && e.personType === "TEACHER"
        );
        nextDraft[keyT] = {
          classId: cls.id,
          personType: "TEACHER",
          teacherId: primaryTeacher?.id || null,
          status: existingT?.status || "PRESENT",
          substituteName: existingT?.substituteName || "",
          note: existingT?.note || "",
        };
      }

      // Trợ giảng chính + Trợ giảng đi thay tạm thời của lớp trong ngày
      const combinedTAs: Array<{
        ta: { id: string; fullName: string; phone: string | null };
        isSub: boolean;
      }> = [
        ...cls.tas.map((t) => ({ ta: t.ta, isSub: false })),
        ...(cls.substitutes || [])
          .filter((s) => !cls.tas.some((t) => t.ta.id === s.substituteTa.id))
          .map((s) => ({ ta: s.substituteTa, isSub: true })),
      ];

      const targetTAs = isTA
        ? combinedTAs.filter((t) => t.ta.id === user.id)
        : combinedTAs;

      for (const taWrap of targetTAs) {
        const keyA = `${cls.id}_TA_${taWrap.ta.id}`;
        const existingA = entries.find(
          (e) => e.classId === cls.id && e.personType === "TA" && e.userId === taWrap.ta.id
        );
        nextDraft[keyA] = {
          entryId: existingA?.id || null,
          classId: cls.id,
          personType: "TA",
          userId: taWrap.ta.id,
          status: existingA?.status || "PRESENT",
          substituteName: existingA?.substituteName || "",
          isSubstitute: taWrap.isSub || Boolean(existingA?.isSubstitute),
          studentCountSnapshot: existingA?.studentCountSnapshot ?? cls._count?.students ?? 0,
          isLockedByConsultant: Boolean(existingA?.isLockedByConsultant),
          lockedByName: existingA?.lockedBy?.fullName || null,
          lockByConsultant: Boolean(existingA?.isLockedByConsultant),
          note: existingA?.note || "",
        };
      }
    }
    setDraft(nextDraft);
    setLoading(false);
  }, [dateStr, monthKey, onlyScheduled, campusId, tab, isTA, user.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSaveTimesheet() {
    setSaving(true);
    const items = Object.values(draft);
    const res = await fetch("/api/timesheet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: dateStr, items }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      notify(data.error || "Không thể lưu chấm công");
      return;
    }
    notify(`Đã lưu chấm công ngày ${dateStr} (${data.savedCount} lượt)!`);
    loadData();
  }

  async function handleToggleEntryLock(keyA: string) {
    const dA = draft[keyA];
    if (!dA) return;
    const nextLocked = !dA.isLockedByConsultant;
    if (dA.entryId) {
      const res = await fetch("/api/timesheet", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_entry_lock",
          entryId: dA.entryId,
          isLockedByConsultant: nextLocked,
        }),
      });
      if (res.ok) {
        notify(
          nextLocked
            ? "Đã KHÓA chấm công buổi này — Trợ giảng không thể tự chỉnh sửa!"
            : "Đã MỞ KHÓA chấm công buổi này!"
        );
        loadData();
      }
    } else {
      // Nếu chưa lưu DB -> bật cờ khóa và lưu ngay dòng này
      setSaving(true);
      const res = await fetch("/api/timesheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: dateStr,
          items: [{ ...dA, lockByConsultant: nextLocked }],
        }),
      });
      setSaving(false);
      if (res.ok) {
        notify(
          nextLocked
            ? "Đã lưu & KHÓA chấm công buổi này!"
            : "Đã lưu & mở khóa chấm công buổi này!"
        );
        loadData();
      }
    }
  }

  async function handleToggleLock() {
    const activeMonth = tab === "daily" ? dateStr.slice(0, 7) : monthKey;
    const res = await fetch("/api/timesheet", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_lock", monthKey: activeMonth, isLocked: !isLocked }),
    });
    if (res.ok) {
      setIsLocked(!isLocked);
      notify(
        !isLocked
          ? `Đã KHÓA quyền chấm công của Trợ giảng tháng ${activeMonth}!`
          : `Đã MỞ KHÓA chấm công tháng ${activeMonth}!`
      );
    }
  }

  async function handleSaveThresholds(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/timesheet", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_settings", ...thresholdDraft }),
    });
    if (res.ok) {
      setThresholds(thresholdDraft);
      notify("Đã cập nhật ngưỡng % cảnh báo vắng cho Trợ giảng!");
      loadData();
    }
  }

  const activeMonth = tab === "daily" ? dateStr.slice(0, 7) : monthKey;
  const taDisabled = isTA && isLocked;

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-orange-600" />
            {isTA ? "Chấm công ca làm việc của tôi" : "Chấm công GV/TG, Dạy thay & Chuyên cần"}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isTA
              ? "Tự chấm công và chỉnh sửa ca làm việc hàng ngày cho đến khi Phòng Giáo vụ khóa sổ tháng."
              : "Tư vấn & Quản lý điểm danh Giáo viên/Trợ giảng, ghi nhận dạy thay, xuất bảng công và báo cáo % vắng."}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isTA && (
            <>
              <a
                href={`/api/export?report=timesheet&month=${activeMonth}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Xuất Bảng công ({activeMonth})
              </a>
              <a
                href={`/api/export?report=ta_absence_report&month=${activeMonth}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-50 border border-orange-200 text-orange-800 text-xs font-semibold hover:bg-orange-100"
              >
                <FileSpreadsheet className="w-4 h-4 text-orange-600" /> Xuất Báo cáo % Vắng
              </a>
            </>
          )}

          {isAdminOrAcademic && (
            <button
              onClick={handleToggleLock}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold ${
                isLocked
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "bg-slate-800 text-white hover:bg-slate-900"
              }`}
            >
              {isLocked ? (
                <>
                  <Unlock className="w-3.5 h-3.5" /> Đang khóa tháng {activeMonth} (Mở)
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" /> Khóa chấm công tháng {activeMonth}
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Trạng thái khóa sổ đối với TG */}
      {isLocked && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm font-medium flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          Phòng Giáo vụ đã khóa sổ chấm công tháng <strong>{activeMonth}</strong>.{" "}
          {isTA ? "Bạn chỉ có thể xem lại, không thể chỉnh sửa." : "Trợ giảng không còn quyền tự sửa tháng này."}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2">
        <button
          onClick={() => setTab("daily")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold ${
            tab === "daily" ? "bg-orange-600 text-white" : "bg-white border border-slate-200 text-slate-700"
          }`}
        >
          {isTA ? "Chấm công theo ngày" : "Điểm danh GV & TG / Dạy thay"}
        </button>
        <button
          onClick={() => setTab("report")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold ${
            tab === "report" ? "bg-orange-600 text-white" : "bg-white border border-slate-200 text-slate-700"
          }`}
        >
          {isTA ? "Thống kê chuyên cần tháng" : "Báo cáo % Vắng & Cài đặt cảnh báo"}
        </button>
      </div>

      {/* ==================== TAB 1: CHẤM CÔNG / ĐIỂM DANH CA DẠY THEO NGÀY ==================== */}
      {tab === "daily" && (
        <div className="space-y-3">
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <input
                type="date"
                value={dateStr}
                onChange={(e) => {
                  setDateStr(e.target.value);
                  setMonthKey(e.target.value.slice(0, 7));
                }}
                className="px-3 py-2 border border-orange-300 rounded-xl text-sm font-semibold bg-white"
              />
              {!isTA && user.role !== "CONSULTANT" && (
                <select
                  value={campusId}
                  onChange={(e) => setCampusId(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                >
                  <option value="">Tất cả cơ sở</option>
                  {campuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyScheduled}
                  onChange={(e) => setOnlyScheduled(e.target.checked)}
                />
                Chỉ hiện lớp có lịch trong thứ này
              </label>
            </div>

            <button
              disabled={saving || taDisabled || classes.length === 0}
              onClick={handleSaveTimesheet}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 disabled:opacity-40"
            >
              <Save className="w-4 h-4" /> {saving ? "Đang lưu..." : "Lưu chấm công"}
            </button>
          </div>

          {loading ? (
            <div className="text-sm text-slate-500 text-center py-8">Đang tải danh sách ca dạy...</div>
          ) : classes.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-slate-200">
              Không có ca dạy nào khớp lịch ngày {dateStr}. (Bỏ tích &quot;Chỉ hiện lớp có lịch trong thứ này&quot; để chấm công dạy bù).
            </div>
          ) : (
            <div className="space-y-3">
              {classes.map((cls) => {
                const primaryTeacher = cls.teachers[0]?.teacher;
                const keyT = `${cls.id}_TEACHER_${primaryTeacher?.id || "PRIMARY"}`;
                const dT = draft[keyT];

                const combinedTAs = [
                  ...cls.tas.map((t) => ({ ta: t.ta, isSub: false })),
                  ...(cls.substitutes || [])
                    .filter((s) => !cls.tas.some((t) => t.ta.id === s.substituteTa.id))
                    .map((s) => ({ ta: s.substituteTa, isSub: true })),
                ];
                const targetTAs = isTA
                  ? combinedTAs.filter((t) => t.ta.id === user.id)
                  : combinedTAs;

                return (
                  <div
                    key={cls.id}
                    className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <div>
                        <span className="font-bold text-slate-900">{cls.classCode}</span>
                        <span className="ml-2 text-xs font-semibold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700">
                          {cls.campus.name}
                        </span>
                        <span className="ml-2 text-xs text-slate-500">
                          {cls.timeRange || "-"} • {cls.subject.name}
                        </span>
                        <span className="ml-2 text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                          Sĩ số đang học: {cls._count?.students ?? 0} HS
                        </span>
                      </div>
                      {!isTA && (
                        <Link
                          href={`/classes/${cls.id}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 hover:underline"
                          title="Vào lớp để xem tiến độ, điểm danh thay hoặc thêm TG đi thay"
                        >
                          <Users className="w-3.5 h-3.5" /> Vào lớp / TG đi thay →
                        </Link>
                      )}
                    </div>

                    {/* Hàng điểm danh GIÁO VIÊN (dành cho Tư vấn, Tổ QL, Phòng Giáo vụ, Admin) */}
                    {!isTA && dT && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                            <UserCheck className="w-4 h-4 text-indigo-600" />
                            Giáo viên: <strong>{primaryTeacher?.fullName || "Chưa gán"}</strong>
                          </div>
                          <div className="flex gap-1.5 flex-wrap">
                            {[
                              { val: "PRESENT", label: "Có mặt", cls: "bg-emerald-600 text-white" },
                              { val: "LATE", label: "Đi trễ", cls: "bg-amber-500 text-white" },
                              { val: "ABSENT_EXCUSED", label: "Vắng (có dạy thay)", cls: "bg-red-600 text-white" },
                            ].map((b) => (
                              <button
                                key={b.val}
                                type="button"
                                onClick={() =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    [keyT]: { ...dT, status: b.val as DayEntry["status"] },
                                  }))
                                }
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                                  dT.status === b.val
                                    ? `${b.cls} border-transparent`
                                    : "bg-white text-slate-600 border-slate-300"
                                }`}
                              >
                                {b.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {(dT.status === "ABSENT_EXCUSED" || dT.status === "ABSENT_UNEXCUSED") && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            <input
                              value={dT.substituteName}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  [keyT]: { ...dT, substituteName: e.target.value },
                                }))
                              }
                              placeholder="Nhập tên Giáo viên hoặc Trợ giảng dạy thay..."
                              className="px-3 py-1.5 border border-red-300 bg-white rounded-lg text-xs font-medium"
                            />
                            <input
                              value={dT.note}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  [keyT]: { ...dT, note: e.target.value },
                                }))
                              }
                              placeholder="Ghi chú lý do vắng..."
                              className="px-3 py-1.5 border border-slate-300 bg-white rounded-lg text-xs"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Hàng chấm công TRỢ GIẢNG */}
                    {targetTAs.map((taWrap) => {
                      const keyA = `${cls.id}_TA_${taWrap.ta.id}`;
                      const dA = draft[keyA];
                      if (!dA) return null;
                      const rowLockedForTA = taDisabled || (isTA && Boolean(dA.isLockedByConsultant));
                      return (
                        <div
                          key={keyA}
                          className={`p-3 rounded-xl border space-y-2 ${
                            dA.isLockedByConsultant
                              ? "bg-amber-50/70 border-amber-300"
                              : "bg-orange-50/40 border-orange-200/70"
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5 flex-wrap">
                              <span>
                                Trợ giảng: <strong>{taWrap.ta.fullName}</strong>
                              </span>
                              {(taWrap.isSub || dA.isSubstitute) && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800">
                                  Đi thay
                                </span>
                              )}
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                                Ghi nhận: {dA.studentCountSnapshot ?? cls._count?.students ?? 0} HS
                              </span>
                              {dA.isLockedByConsultant && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                                  <Lock className="w-3 h-3" /> Đã khóa ({dA.lockedByName || "Tư vấn"})
                                </span>
                              )}
                            </div>
                            <div className="flex gap-1.5 flex-wrap items-center">
                              {[
                                { val: "PRESENT", label: "Đi làm", cls: "bg-emerald-600 text-white" },
                                { val: "LATE", label: "Đi trễ", cls: "bg-amber-500 text-white" },
                                { val: "ABSENT_EXCUSED", label: "Vắng CP", cls: "bg-sky-600 text-white" },
                                { val: "ABSENT_UNEXCUSED", label: "Vắng KP", cls: "bg-red-600 text-white" },
                              ].map((b) => (
                                <button
                                  key={b.val}
                                  type="button"
                                  disabled={rowLockedForTA}
                                  onClick={() =>
                                    setDraft((prev) => ({
                                      ...prev,
                                      [keyA]: { ...dA, status: b.val as DayEntry["status"] },
                                    }))
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border disabled:opacity-50 ${
                                    dA.status === b.val
                                      ? `${b.cls} border-transparent`
                                      : "bg-white text-slate-600 border-slate-300"
                                  }`}
                                >
                                  {b.label}
                                </button>
                              ))}

                              {canLockDailyEntry && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleEntryLock(keyA)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                                    dA.isLockedByConsultant
                                      ? "bg-red-600 text-white border-red-600 hover:bg-red-700"
                                      : "bg-slate-800 text-white border-slate-800 hover:bg-slate-900"
                                  }`}
                                  title="Khóa buổi chấm công này để Trợ giảng không tự sửa lại"
                                >
                                  {dA.isLockedByConsultant ? (
                                    <>
                                      <Unlock className="w-3 h-3" /> Mở khóa
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="w-3 h-3" /> Khóa ngày này
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(dA.status === "ABSENT_EXCUSED" || dA.status === "ABSENT_UNEXCUSED") && (
                              <input
                                disabled={rowLockedForTA}
                                value={dA.substituteName}
                                onChange={(e) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    [keyA]: { ...dA, substituteName: e.target.value },
                                  }))
                                }
                                placeholder="Tên Trợ giảng trực thay (nếu có)..."
                                className="px-3 py-1.5 border border-orange-300 bg-white rounded-lg text-xs disabled:opacity-60"
                              />
                            )}
                            <input
                              disabled={rowLockedForTA}
                              value={dA.note}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  [keyA]: { ...dA, note: e.target.value },
                                }))
                              }
                              placeholder="Ghi chú ca làm việc..."
                              className="px-3 py-1.5 border border-slate-300 bg-white rounded-lg text-xs disabled:opacity-60"
                            />
                          </div>
                        </div>
                      );
                    })}

                    {targetTAs.length === 0 && !isTA && (
                      <div className="text-xs text-amber-700 bg-amber-50 px-3 py-2 rounded-lg">
                        Lớp này chưa có Trợ giảng — Tư vấn có thể bấm &quot;Điểm danh HS →&quot; ở góc trên để điểm danh trực tiếp.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: BÁO CÁO CHUYÊN CẦN & % VẮNG + CÀI ĐẶT NGƯỠNG ==================== */}
      {tab === "report" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
            <div className="flex items-center gap-2.5">
              <span className="text-sm font-semibold text-slate-700">Chọn tháng báo cáo:</span>
              <input
                type="month"
                value={monthKey}
                onChange={(e) => setMonthKey(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-xl text-sm font-semibold"
              />
            </div>

            {isAdminOrAcademic && (
              <form onSubmit={handleSaveThresholds} className="flex items-center gap-2 flex-wrap text-xs">
                <Settings className="w-4 h-4 text-orange-600" />
                <span className="font-semibold text-slate-700">Ngưỡng cảnh báo TG:</span>
                <label className="flex items-center gap-1">
                  Tổng:
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={thresholdDraft.maxOverallPct}
                    onChange={(e) =>
                      setThresholdDraft({ ...thresholdDraft, maxOverallPct: Number(e.target.value) })
                    }
                    className="w-14 px-2 py-1 border border-slate-300 rounded-lg font-bold text-center"
                  />
                  %
                </label>
                <label className="flex items-center gap-1">
                  Từng lớp:
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={thresholdDraft.maxClassPct}
                    onChange={(e) =>
                      setThresholdDraft({ ...thresholdDraft, maxClassPct: Number(e.target.value) })
                    }
                    className="w-14 px-2 py-1 border border-slate-300 rounded-lg font-bold text-center"
                  />
                  %
                </label>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-orange-600 text-white font-semibold hover:bg-orange-700"
                >
                  Lưu ngưỡng
                </button>
              </form>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Trợ giảng</th>
                    <th className="px-4 py-3 text-center">Tổng ca</th>
                    <th className="px-4 py-3 text-center">Có mặt / Trễ</th>
                    <th className="px-4 py-3 text-center">Vắng (CP/KP)</th>
                    <th className="px-4 py-3 text-center">% Vắng tổng (≤{thresholds.maxOverallPct}%)</th>
                    <th className="px-4 py-3">% Vắng theo từng lớp (≤{thresholds.maxClassPct}%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {taReport.map((r) => (
                    <tr
                      key={r.ta.id}
                      className={r.exceedsOverallThreshold ? "bg-red-50/40" : "hover:bg-slate-50"}
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          {r.exceedsOverallThreshold && (
                            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                          )}
                          {r.ta.fullName}
                        </div>
                        <div className="text-xs text-slate-500">{r.ta.email}</div>
                      </td>
                      <td className="px-4 py-3 text-center font-bold">{r.totalShifts}</td>
                      <td className="px-4 py-3 text-center text-xs">
                        <span className="text-emerald-700 font-bold">{r.present}</span> /{" "}
                        <span className="text-amber-700 font-bold">{r.late}</span>
                      </td>
                      <td className="px-4 py-3 text-center text-xs">
                        <span className="text-sky-700 font-semibold">{r.absentExcused}</span> /{" "}
                        <span className="text-red-600 font-bold">{r.absentUnexcused}</span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`text-xs font-extrabold px-2.5 py-1 rounded-full ${
                            r.exceedsOverallThreshold
                              ? "bg-red-600 text-white"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {r.overallAbsencePct}%
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {r.classesBreakdown.map((cb) => (
                            <span
                              key={cb.classCode}
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg border ${
                                cb.exceedsClassThreshold
                                  ? "bg-red-100 text-red-800 border-red-300"
                                  : "bg-slate-50 text-slate-700 border-slate-200"
                              }`}
                            >
                              {cb.classCode}: {cb.absent}/{cb.total} ({cb.absencePct}%)
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {taReport.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                        Chưa có dữ liệu chấm công trong tháng {monthKey}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TimesheetPage() {
  return <AppShell>{(user) => <TimesheetContent user={user} />}</AppShell>;
}
