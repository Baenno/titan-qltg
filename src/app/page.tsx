"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppShell, { AuthUser } from "@/components/AppShell";
import {
  BookOpen,
  Users,
  UserCheck,
  AlertCircle,
  Clock,
  ArrowRight,
  Building2,
  ClipboardCheck,
} from "lucide-react";

interface DashboardData {
  stats: {
    totalClasses: number;
    totalStudents: number;
    totalTAs: number;
    totalTeachers: number;
    pendingTasks: number;
    overdueTasks: number;
  };
  recentClasses: Array<{
    id: string;
    classCode: string;
    grade: number;
    daysOfWeek: string | null;
    timeRange: string | null;
    rawTeachers: string | null;
    campus: { name: string; code: string };
    subject: { name: string; code: string };
    tas: Array<{ ta: { id: string; fullName: string; phone: string | null } }>;
    _count: { students: number };
  }>;
  overdueTasks: Array<{
    id: string;
    title: string;
    dueAt: string;
    status: string;
    assignee: { fullName: string };
    class?: { classCode: string } | null;
  }>;
  campusStats: Array<{
    id: string;
    code: string;
    name: string;
    _count: { classes: number };
  }>;
}

function DashboardContent({ user }: { user: AuthUser }) {
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    fetch("/api/dashboard")
      .then((r) => r.json())
      .then((d) => setData(d));
  }, []);

  if (!data) {
    return <div className="text-sm text-slate-500">Đang tải số liệu tổng quan...</div>;
  }

  const cards = [
    {
      label: user.role === "TA" ? "Lớp phụ trách" : "Tổng số lớp",
      value: data.stats.totalClasses,
      icon: BookOpen,
      cls: "bg-orange-50 text-orange-600",
    },
    {
      label: user.role === "TA" ? "HS trong các lớp" : "Học sinh đang học",
      value: data.stats.totalStudents.toLocaleString("vi-VN"),
      icon: Users,
      cls: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Trợ giảng hoạt động",
      value: data.stats.totalTAs,
      icon: UserCheck,
      cls: "bg-indigo-50 text-indigo-600",
    },
    {
      label: "Nhiệm vụ trễ hạn",
      value: data.stats.overdueTasks,
      icon: AlertCircle,
      cls: data.stats.overdueTasks > 0 ? "bg-red-50 text-red-600" : "bg-slate-100 text-slate-600",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Xin chào, {user.fullName}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {user.role === "TA"
              ? "Chọn lớp bên dưới để điểm danh nhanh, chấm BTVN và nhập điểm thi."
              : "Tổng quan tình hình lớp học, trợ giảng và tiến độ công việc toàn hệ thống."}
          </p>
        </div>
        {user.role !== "TA" && (
          <div className="flex gap-2">
            <Link
              href="/tasks"
              className="px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700"
            >
              + Giao nhiệm vụ
            </Link>
            {(user.role === "ADMIN" || user.role === "ACADEMIC_AFFAIRS") && (
              <Link
                href="/import"
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50"
              >
                Import Excel
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${c.cls}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 text-2xl font-bold text-slate-900">{c.value}</div>
              <div className="text-xs text-slate-500 mt-0.5">{c.label}</div>
            </div>
          );
        })}
      </div>

      {/* Cơ sở Overview (cho Quản lý trở lên) */}
      {user.role !== "TA" && data.campusStats.length > 0 && (
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 font-bold text-slate-900 mb-3">
            <Building2 className="w-4 h-4 text-orange-600" />
            Phân bổ lớp theo Cơ sở
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {data.campusStats.map((cp) => (
              <Link
                key={cp.id}
                href={`/classes?campusId=${cp.id}`}
                className="p-3 rounded-xl bg-slate-50 hover:bg-orange-50 border border-slate-200 hover:border-orange-200 transition"
              >
                <div className="text-xs font-semibold text-slate-500">{cp.code}</div>
                <div className="text-sm font-bold text-slate-900 truncate">{cp.name}</div>
                <div className="text-xs text-orange-600 font-semibold mt-1">
                  {cp._count.classes} lớp
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Danh sách lớp */}
        <div className="lg:col-span-2 bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-slate-900">
              {user.role === "TA" ? "Danh sách lớp tôi phụ trách" : "Lớp học đang hoạt động"}
            </h2>
            <Link href="/classes" className="text-xs font-semibold text-orange-600 hover:underline flex items-center gap-1">
              Xem tất cả <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.recentClasses.map((cls) => (
              <Link
                key={cls.id}
                href={`/classes/${cls.id}`}
                className="p-3.5 rounded-xl border border-slate-200 hover:border-orange-400 hover:bg-orange-50/30 transition flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{cls.classCode}</span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {cls.campus.name}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {cls.subject.name} • Khối {cls.grade} • {cls._count.students} HS
                  </div>
                  {(cls.daysOfWeek || cls.timeRange) && (
                    <div className="text-xs text-slate-600 mt-1">
                      Thứ {cls.daysOfWeek || "-"} ({cls.timeRange || "-"})
                    </div>
                  )}
                  {cls.rawTeachers && (
                    <div className="text-xs text-slate-500 truncate mt-0.5">
                      GV: {cls.rawTeachers}
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-[11px] text-slate-500 truncate">
                    TG: {cls.tas.map((t) => t.ta.fullName).join(", ") || "Chưa gán"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600">
                    <ClipboardCheck className="w-3.5 h-3.5" /> Điểm danh
                  </span>
                </div>
              </Link>
            ))}
            {data.recentClasses.length === 0 && (
              <div className="col-span-2 text-sm text-slate-500 py-6 text-center">
                Chưa có lớp học nào trong phạm vi của bạn.
              </div>
            )}
          </div>
        </div>

        {/* Nhiệm vụ & Cảnh báo */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-slate-900">Nhiệm vụ cần chú ý</h2>
            <Link href="/tasks" className="text-xs font-semibold text-orange-600 hover:underline">
              Tất cả
            </Link>
          </div>
          <div className="space-y-2.5">
            {data.overdueTasks.map((t) => (
              <div
                key={t.id}
                className={`p-3 rounded-xl border ${
                  t.status === "OVERDUE"
                    ? "bg-red-50 border-red-200"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      t.status === "OVERDUE"
                        ? "bg-red-600 text-white"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {t.status === "OVERDUE" ? "TRỄ HẠN" : "ĐANG CHỜ"}
                  </span>
                  {t.class && (
                    <span className="text-[11px] font-semibold text-slate-600">
                      {t.class.classCode}
                    </span>
                  )}
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-1.5">{t.title}</div>
                <div className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Hạn: {new Date(t.dueAt).toLocaleString("vi-VN")}
                </div>
                {user.role !== "TA" && (
                  <div className="text-xs text-slate-600 mt-0.5">TG: {t.assignee.fullName}</div>
                )}
              </div>
            ))}
            {data.overdueTasks.length === 0 && (
              <div className="text-sm text-slate-500 text-center py-6">
                Không có nhiệm vụ nào đang chờ xử lý.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return <AppShell>{(user) => <DashboardContent user={user} />}</AppShell>;
}
