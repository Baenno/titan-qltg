"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AppShell, { AuthUser } from "@/components/AppShell";
import { CalendarDays, Clock, ClipboardCheck, CheckCircle2, CalendarOff } from "lucide-react";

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
  subject: { name: string };
  tas: Array<{ ta: { fullName: string } }>;
  _count: { students: number };
  isHoliday?: boolean;
  holidayTitle?: string | null;
  todaySession?: { id: string; status: string; attendanceCount: number } | null;
}

const DAYS = [
  { num: 2, label: "Thứ 2" },
  { num: 3, label: "Thứ 3" },
  { num: 4, label: "Thứ 4" },
  { num: 5, label: "Thứ 5" },
  { num: 6, label: "Thứ 6" },
  { num: 7, label: "Thứ 7" },
  { num: 8, label: "Chủ nhật" },
];

function ScheduleContent({ user }: { user: AuthUser }) {
  const router = useRouter();
  const [campuses, setCampuses] = useState<Array<{ id: string; name: string }>>([]);
  const [campusId, setCampusId] = useState("");
  const [todayVnDay, setTodayVnDay] = useState<number>(2);
  const [todayClasses, setTodayClasses] = useState<ScheduleClass[]>([]);
  const [weekly, setWeekly] = useState<Record<number, ScheduleClass[]>>({});
  const [loading, setLoading] = useState(true);
  const [openingId, setOpeningId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/meta")
      .then((r) => r.json())
      .then((d) => setCampuses(d.campuses || []));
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

  const todayLabel = DAYS.find((d) => d.num === todayVnDay)?.label || "Hôm nay";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-orange-600" />
            Thời khóa biểu tự động
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tự nhận diện lịch học hàng tuần từ cột THỨ (2-4-6, 3-5, 7-CN...) & THỜI GIAN
          </p>
        </div>
        {user.role !== "TA" && (
          <select
            value={campusId}
            onChange={(e) => setCampusId(e.target.value)}
            className="px-3.5 py-2 border border-slate-300 rounded-xl text-sm bg-white"
          >
            <option value="">Tất cả cơ sở</option>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* LỚP HỌC HÔM NAY - ĐIỂM DANH 1 CHẠM */}
      <div className="bg-gradient-to-r from-orange-50 to-amber-50 rounded-2xl p-4 sm:p-5 border border-orange-200">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-orange-900 text-base sm:text-lg">
            Lịch dạy hôm nay — {todayLabel} ({new Date().toLocaleDateString("vi-VN")})
          </h2>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-orange-600 text-white">
            {todayClasses.length} lớp
          </span>
        </div>

        {loading ? (
          <div className="text-sm text-slate-500">Đang tải lịch hôm nay...</div>
        ) : todayClasses.length === 0 ? (
          <div className="text-sm text-slate-600 bg-white/80 rounded-xl p-4 border border-orange-100">
            Hôm nay ({todayLabel}) không có lớp nào theo TKB trong phạm vi của bạn.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {todayClasses.map((cls) => (
              <div
                key={cls.id}
                className="bg-white rounded-2xl p-4 border border-orange-200 shadow-sm flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 text-base">{cls.classCode}</span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700">
                      {cls.campus.name}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1 flex items-center gap-1.5 font-medium">
                    <Clock className="w-3.5 h-3.5 text-orange-500" />
                    {cls.timeRange || `${cls.startTime || ""} - ${cls.endTime || ""}`} • {cls._count.students} HS
                  </div>
                  {cls.rawTeachers && (
                    <div className="text-xs text-slate-500 truncate mt-1">GV: {cls.rawTeachers}</div>
                  )}
                </div>

                {cls.isHoliday ? (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 bg-red-50 px-3 py-2 rounded-xl">
                    <CalendarOff className="w-4 h-4" /> Nghỉ lễ: {cls.holidayTitle}
                  </div>
                ) : (
                  <button
                    disabled={openingId === cls.id}
                    onClick={() => handleQuickAttend(cls.id)}
                    className={`w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      cls.todaySession?.status === "COMPLETED"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                        : "bg-orange-600 text-white hover:bg-orange-700"
                    }`}
                  >
                    {cls.todaySession?.status === "COMPLETED" ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" /> Đã điểm danh ({cls.todaySession.attendanceCount} HS) • Xem lại
                      </>
                    ) : (
                      <>
                        <ClipboardCheck className="w-4 h-4" />{" "}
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

      {/* THỜI KHÓA BIỂU CẢ TUẦN (THỨ 2 -> CHỦ NHẬT) */}
      <div className="space-y-3">
        <h2 className="font-bold text-slate-900 text-base">Thời khóa biểu theo tuần (Thứ 2 – Chủ nhật)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {DAYS.map((d) => {
            const list = weekly[d.num] || [];
            const isToday = d.num === todayVnDay;
            return (
              <div
                key={d.num}
                className={`bg-white rounded-2xl border p-3.5 flex flex-col gap-2.5 ${
                  isToday ? "border-orange-400 ring-2 ring-orange-100" : "border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <span className={`font-bold text-sm ${isToday ? "text-orange-600" : "text-slate-900"}`}>
                    {d.label} {isToday && "(Hôm nay)"}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">{list.length} lớp</span>
                </div>
                <div className="space-y-2">
                  {list.map((cls) => (
                    <Link
                      key={cls.id}
                      href={`/classes/${cls.id}`}
                      className="block p-2.5 rounded-xl bg-slate-50 hover:bg-orange-50 border border-slate-100 hover:border-orange-200 transition"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs text-slate-900">{cls.classCode}</span>
                        <span className="text-[10px] font-semibold text-orange-700">{cls.campus.code}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {cls.timeRange || "-"}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        TG: {cls.tas.map((t) => t.ta.fullName).join(", ") || "-"}
                      </div>
                    </Link>
                  ))}
                  {list.length === 0 && (
                    <div className="text-xs text-slate-400 py-3 text-center">Không có lớp</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function SchedulePage() {
  return <AppShell>{(user) => <ScheduleContent user={user} />}</AppShell>;
}
