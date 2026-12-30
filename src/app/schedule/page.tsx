"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AppShell, { AuthUser } from "@/components/AppShell";
import { CalendarDays, Clock, ClipboardCheck, CheckCircle2, CalendarOff, Search } from "lucide-react";

interface ScheduleClass {
  id: string;
  classCode: string;
  grade: number;
  daysOfWeek: string | null;
  timeRange: string | null;
  startTime: string | null;
  endTime: string | null;
  rawTeachers: string | null;
  campus: { id: string; name: string; code: string };
  subject: { id?: string; name: string; code?: string };
  tas: Array<{ ta: { fullName: string } }>;
  _count: { students: number };
  isHoliday?: boolean;
  holidayTitle?: string | null;
  todaySession?: { id: string; status: string; attendanceCount: number } | null;
}

const DAYS = [
  { num: 2, label: "Thứ 2", short: "T2" },
  { num: 3, label: "Thứ 3", short: "T3" },
  { num: 4, label: "Thứ 4", short: "T4" },
  { num: 5, label: "Thứ 5", short: "T5" },
  { num: 6, label: "Thứ 6", short: "T6" },
  { num: 7, label: "Thứ 7", short: "T7" },
  { num: 8, label: "Chủ nhật", short: "CN" },
];

function ScheduleContent({ user }: { user: AuthUser }) {
  const router = useRouter();
  const [campuses, setCampuses] = useState<Array<{ id: string; name: string }>>([]);
  const [subjects, setSubjects] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [campusId, setCampusId] = useState("");
  const [subjectCode, setSubjectCode] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [search, setSearch] = useState("");

  const [todayVnDay, setTodayVnDay] = useState<number>(2);
  const [todayClasses, setTodayClasses] = useState<ScheduleClass[]>([]);
  const [weekly, setWeekly] = useState<Record<number, ScheduleClass[]>>({});
  const [loading, setLoading] = useState(true);
  const [openingId, setOpeningId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/meta")
      .then((r) => r.json())
      .then((d) => {
        setCampuses(d.campuses || []);
        setSubjects(d.subjects || []);
      });
  }, []);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    const qs = campusId ? `?campusId=${campusId}` : "";
    const res = await fetch(`/api/schedule${qs}`);
    const data = await res.json();
    setTodayVnDay(data.todayVnDay || 2);
    setTodayClasses(data.todayClasses || []);
    setWeekly(data.weekly || {});
    setLoading(false);
  }, [campusId]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  async function handleQuickAttend(classId: string) {
    setOpeningId(classId);
    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classId }),
    });
    if (res.ok) {
      router.push(`/classes/${classId}`);
    } else {
      setOpeningId(null);
    }
  }

  const filterFn = useCallback(
    (cls: ScheduleClass) => {
      if (subjectCode && cls.subject.code !== subjectCode) return false;
      if (gradeFilter && cls.grade !== Number(gradeFilter)) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hit =
          cls.classCode.toLowerCase().includes(q) ||
          (cls.rawTeachers || "").toLowerCase().includes(q) ||
          cls.tas.some((t) => t.ta.fullName.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    },
    [subjectCode, gradeFilter, search]
  );

  const filteredToday = useMemo(() => todayClasses.filter(filterFn), [todayClasses, filterFn]);

  const todayLabel = DAYS.find((d) => d.num === todayVnDay)?.label || "Hôm nay";

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-orange-600" />
            Thời khóa biểu 7 ngày (Thứ 2 – Chủ nhật)
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tự nhận diện lịch học hàng tuần & ca học (VD: U7 13:30–17:30, A/B/D/F 17:45–19:15...)
          </p>
        </div>
      </div>

      {/* Bộ lọc nhanh trên TKB */}
      <div className="bg-white rounded-2xl p-3 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Lọc nhanh mã lớp, giáo viên, trợ giảng..."
            className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-xl text-sm"
          />
        </div>
        {user.role !== "TA" && (
          <select
            value={campusId}
            onChange={(e) => setCampusId(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-xl text-sm bg-white"
          >
            <option value="">Tất cả cơ sở</option>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        <select
          value={subjectCode}
          onChange={(e) => setSubjectCode(e.target.value)}
          className="px-3 py-1.5 border border-slate-300 rounded-xl text-sm bg-white"
        >
          <option value="">Tất cả môn</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.code}>
              {s.name} ({s.code})
            </option>
          ))}
        </select>
        <select
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value)}
          className="px-3 py-1.5 border border-slate-300 rounded-xl text-sm bg-white"
        >
          <option value="">Tất cả khối</option>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
            <option key={g} value={g}>
              Khối {g}
            </option>
          ))}
        </select>
      </div>

      {/* LỚP HỌC HÔM NAY - ĐIỂM DANH 1 CHẠM */}
      <div className="bg-gradient-to-r from-orange-50 to-amber-50 rounded-2xl p-4 border border-orange-200">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-orange-900 text-sm sm:text-base">
            Lịch dạy hôm nay — {todayLabel} ({new Date().toLocaleDateString("vi-VN")})
          </h2>
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-orange-600 text-white">
            {filteredToday.length} lớp
          </span>
        </div>

        {loading ? (
          <div className="text-sm text-slate-500">Đang tải lịch hôm nay...</div>
        ) : filteredToday.length === 0 ? (
          <div className="text-xs sm:text-sm text-slate-600 bg-white/80 rounded-xl p-3 border border-orange-100">
            Hôm nay ({todayLabel}) không có lớp nào khớp bộ lọc.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 max-h-64 overflow-y-auto pr-1">
            {filteredToday.map((cls) => (
              <div
                key={cls.id}
                className="bg-white rounded-xl p-3 border border-orange-200 shadow-sm flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-bold text-slate-900 text-sm">{cls.classCode}</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700">
                      {cls.campus.code}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5 flex items-center gap-1 font-medium">
                    <Clock className="w-3 h-3 text-orange-500" />
                    {cls.timeRange || "-"} • {cls._count.students} HS
                  </div>
                </div>

                {cls.isHoliday ? (
                  <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 bg-red-50 px-2 py-1 rounded-lg">
                    <CalendarOff className="w-3.5 h-3.5" /> Nghỉ: {cls.holidayTitle}
                  </div>
                ) : (
                  <button
                    disabled={openingId === cls.id}
                    onClick={() => handleQuickAttend(cls.id)}
                    className={`w-full py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition ${
                      cls.todaySession?.status === "COMPLETED"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-orange-600 text-white hover:bg-orange-700"
                    }`}
                  >
                    {cls.todaySession?.status === "COMPLETED" ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Đã ĐD ({cls.todaySession.attendanceCount})
                      </>
                    ) : (
                      <>
                        <ClipboardCheck className="w-3.5 h-3.5" />{" "}
                        {openingId === cls.id ? "Đang mở..." : "Điểm danh ngay"}
                      </>
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* THỜI KHÓA BIỂU 7 CỘT NGANG (THỨ 2 -> CHỦ NHẬT) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-900 text-base">Lưới Thời khóa biểu 7 ngày</h2>
          <span className="text-xs text-slate-400">Cuộn ngang nếu màn hình nhỏ</span>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="grid grid-cols-7 gap-2 min-w-[1050px]">
            {DAYS.map((d) => {
              const list = (weekly[d.num] || []).filter(filterFn);
              const isToday = d.num === todayVnDay;
              return (
                <div
                  key={d.num}
                  className={`bg-white rounded-2xl border p-2.5 flex flex-col gap-2 ${
                    isToday
                      ? "border-orange-400 ring-2 ring-orange-100 bg-orange-50/20"
                      : "border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 sticky top-0 bg-white/95 rounded-t-xl">
                    <span className={`font-bold text-xs ${isToday ? "text-orange-600" : "text-slate-900"}`}>
                      {d.label}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {list.length}
                    </span>
                  </div>

                  <div className="space-y-1.5 max-h-[620px] overflow-y-auto pr-0.5">
                    {list.map((cls) => (
                      <Link
                        key={cls.id}
                        href={`/classes/${cls.id}`}
                        className="block p-2 rounded-xl bg-slate-50 hover:bg-orange-50 border border-slate-100 hover:border-orange-300 transition"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-xs text-slate-900 truncate">
                            {cls.classCode}
                          </span>
                          <span className="text-[9px] font-bold text-orange-700 shrink-0">
                            {cls.campus.code}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-600 font-medium mt-0.5">
                          {cls.timeRange || "-"}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate mt-0.5">
                          {cls.tas.length > 0 ? cls.tas.map((t) => t.ta.fullName).join(", ") : "Chưa có TG"}
                        </div>
                      </Link>
                    ))}
                    {list.length === 0 && (
                      <div className="text-[11px] text-slate-400 py-4 text-center">Trống</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SchedulePage() {
  return <AppShell>{(user) => <ScheduleContent user={user} />}</AppShell>;
}
