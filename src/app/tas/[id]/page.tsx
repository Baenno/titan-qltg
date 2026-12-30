"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import AppShell, { AuthUser } from "@/components/AppShell";
import { ArrowLeft, User, Phone, Mail, MapPin, GraduationCap, BookOpen, CheckSquare, CalendarCheck } from "lucide-react";

interface TAProfile {
  ta: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    birthYear: number | null;
    permanentAddress: string | null;
    temporaryAddress: string | null;
    university: string | null;
    major: string | null;
    classAssignments: Array<{
      class: {
        id: string;
        classCode: string;
        daysOfWeek: string | null;
        timeRange: string | null;
        campus: { name: string };
        subject: { name: string };
        _count: { students: number };
      };
    }>;
    workTimesheets: Array<{
      id: string;
      workDate: string;
      status: string;
      note: string | null;
      class: { classCode: string; campus: { name: string } };
    }>;
    assignedTasks: Array<{
      id: string;
      title: string;
      status: string;
      dueAt: string;
      completionNote: string | null;
      class?: { classCode: string } | null;
      creator: { fullName: string };
    }>;
  };
  monthStats: {
    monthKey: string;
    totalShifts: number;
    absentShifts: number;
    lateShifts: number;
    absencePct: number;
  };
}

function TAProfileContent({ user }: { user: AuthUser }) {
  const params = useParams();
  const taId = String(params.id);
  const [data, setData] = useState<TAProfile | null>(null);

  useEffect(() => {
    fetch(`/api/tas/${taId}`)
      .then((r) => r.json())
      .then((d) => setData(d));
  }, [taId]);

  if (user.role === "TA") {
    return <div className="p-6 text-sm text-slate-500">Không có quyền truy cập.</div>;
  }

  if (!data || !data.ta) {
    return <div className="text-sm text-slate-500">Đang tải hồ sơ Trợ giảng...</div>;
  }

  const { ta, monthStats } = data;

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
        <Link href="/tas" className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 mb-3">
          <ArrowLeft className="w-3.5 h-3.5" /> Quay lại Tra cứu Trợ giảng
        </Link>

        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
            <User className="w-6 h-6" />
          </div>
          <div className="space-y-1.5 flex-1">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{ta.fullName}</h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs sm:text-sm text-slate-600">
              <div className="flex items-center gap-1.5">
                <Phone className="w-4 h-4 text-slate-400" /> SĐT: <strong className="font-mono">{ta.phone || "-"}</strong>
              </div>
              <div className="flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-slate-400" /> {ta.email}
              </div>
              <div className="flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-slate-400" />
                {ta.university || "-"} {ta.major ? `(${ta.major})` : ""} {ta.birthYear ? `• Năm sinh: ${ta.birthYear}` : ""}
              </div>
              <div className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-slate-400" />
                Tạm trú: {ta.temporaryAddress || "-"} | Thường trú: {ta.permanentAddress || "-"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Thống kê chuyên cần tháng */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-200">
          <div className="text-xs text-slate-500">Tổng ca tháng {monthStats.monthKey}</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{monthStats.totalShifts}</div>
        </div>
        <div className="bg-amber-50 rounded-2xl p-4 border border-amber-200">
          <div className="text-xs text-amber-800">Số ca đi trễ</div>
          <div className="text-2xl font-bold text-amber-800 mt-1">{monthStats.lateShifts}</div>
        </div>
        <div className="bg-red-50 rounded-2xl p-4 border border-red-200">
          <div className="text-xs text-red-700">Số ca vắng</div>
          <div className="text-2xl font-bold text-red-700 mt-1">{monthStats.absentShifts}</div>
        </div>
        <div className="bg-orange-50 rounded-2xl p-4 border border-orange-200">
          <div className="text-xs text-orange-800">Tỷ lệ % vắng tháng</div>
          <div className="text-2xl font-extrabold text-orange-700 mt-1">{monthStats.absencePct}%</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Các lớp đang trợ giảng */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-3">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-orange-600" /> Các lớp đang trợ giảng ({ta.classAssignments.length})
          </h2>
          <div className="space-y-2">
            {ta.classAssignments.map((ca) => (
              <Link
                key={ca.class.id}
                href={`/classes/${ca.class.id}`}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-orange-50 border border-slate-100"
              >
                <div>
                  <div className="font-bold text-sm text-slate-900">{ca.class.classCode}</div>
                  <div className="text-xs text-slate-500">
                    {ca.class.campus.name} • {ca.class.subject.name} • Thứ {ca.class.daysOfWeek || "-"} ({ca.class.timeRange || "-"})
                  </div>
                </div>
                <span className="text-xs font-semibold text-orange-700">{ca.class._count.students} HS →</span>
              </Link>
            ))}
          </div>
        </div>

        {/* Tiến độ nhiệm vụ đang triển khai */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-3">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-orange-600" /> Nhiệm vụ đang triển khai ({ta.assignedTasks.length})
          </h2>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {ta.assignedTasks.map((tk) => (
              <div key={tk.id} className="p-3 rounded-xl border border-slate-200 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      tk.status === "DONE"
                        ? "bg-emerald-100 text-emerald-800"
                        : tk.status === "OVERDUE"
                        ? "bg-red-600 text-white"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {tk.status === "DONE" ? "HOÀN THÀNH" : tk.status === "OVERDUE" ? "TRỄ HẠN" : "ĐANG THỰC HIỆN"}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Hạn: {new Date(tk.dueAt).toLocaleDateString("vi-VN")}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-900">{tk.title}</div>
                {tk.completionNote && (
                  <div className="text-xs text-emerald-700">Báo cáo: {tk.completionNote}</div>
                )}
              </div>
            ))}
            {ta.assignedTasks.length === 0 && (
              <div className="text-xs text-slate-400 text-center py-4">Chưa có nhiệm vụ nào.</div>
            )}
          </div>
        </div>
      </div>

      {/* Lịch sử chấm công gần đây */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-3">
        <h2 className="font-bold text-slate-900 flex items-center gap-2">
          <CalendarCheck className="w-4 h-4 text-orange-600" /> Lịch sử chuyên cần gần đây
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Ngày</th>
                <th className="px-3 py-2">Lớp</th>
                <th className="px-3 py-2">Cơ sở</th>
                <th className="px-3 py-2">Trạng thái</th>
                <th className="px-3 py-2">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ta.workTimesheets.map((w) => (
                <tr key={w.id}>
                  <td className="px-3 py-2">{new Date(w.workDate).toLocaleDateString("vi-VN")}</td>
                  <td className="px-3 py-2 font-bold text-orange-700">{w.class.classCode}</td>
                  <td className="px-3 py-2">{w.class.campus.name}</td>
                  <td className="px-3 py-2 font-semibold">{w.status}</td>
                  <td className="px-3 py-2 text-slate-500">{w.note || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function TAProfilePage() {
  return <AppShell>{(user) => <TAProfileContent user={user} />}</AppShell>;
}
