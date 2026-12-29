"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import AppShell, { AuthUser } from "@/components/AppShell";
import { ArrowLeft, User, Phone, Mail, School, Trophy, CalendarCheck, BookOpen } from "lucide-react";

interface StudentProfileData {
  student: {
    id: string;
    studentCode: string;
    fullName: string;
    gender: string | null;
    dateOfBirth: string | null;
    schoolName: string | null;
    contactName: string | null;
    contactPhone: string | null;
    secondaryPhone: string | null;
    email: string | null;
    currentGrade: number | null;
    status: string;
  };
  attSummary: {
    total: number;
    present: number;
    late: number;
    totalLateMinutes: number;
    absentExcused: number;
    absentUnexcused: number;
  };
  classPerformance: Array<{
    classId: string;
    classCode: string;
    campusName: string;
    subjectName: string;
    enrollmentStatus: string;
    statusNote: string | null;
    totalStudentsInClass: number;
    attendanceRate: number | null;
    totalSessionsRecorded: number;
    myAverage: number | null;
    classOverallAverage: number | null;
    rank: number | null;
    rankedTotal: number;
    exams: Array<{
      examId: string;
      title: string;
      examDate: string;
      score: number | null;
      maxScore: number;
      isAbsent: boolean;
      note: string | null;
      classAverage: number | null;
    }>;
  }>;
  attendanceHistory: Array<{
    id: string;
    date: string;
    classId: string;
    classCode: string;
    topic: string | null;
    status: string;
    lateMinutes: number | null;
    note: string | null;
    homeworkStatus: string | null;
  }>;
}

const ATT_LABEL: Record<string, { label: string; cls: string }> = {
  PRESENT: { label: "Có mặt", cls: "bg-emerald-100 text-emerald-800" },
  LATE: { label: "Đi trễ", cls: "bg-amber-100 text-amber-800" },
  ABSENT_EXCUSED: { label: "Vắng CP", cls: "bg-sky-100 text-sky-800" },
  ABSENT_UNEXCUSED: { label: "Vắng KP", cls: "bg-red-100 text-red-700" },
};

const HW_LABEL: Record<string, string> = {
  COMPLETED: "Đủ BTVN",
  INCOMPLETE: "Thiếu BTVN",
  NOT_DONE: "Không làm",
};

function StudentProfileContent({ user }: { user: AuthUser }) {
  const params = useParams();
  const studentId = String(params.id);
  const [data, setData] = useState<StudentProfileData | null>(null);
  const [filterClassId, setFilterClassId] = useState("");

  useEffect(() => {
    fetch(`/api/students/${studentId}`)
      .then((r) => r.json())
      .then((d) => setData(d));
  }, [studentId]);

  if (!data || !data.student) {
    return <div className="text-sm text-slate-500">Đang tải hồ sơ học sinh...</div>;
  }

  const { student, attSummary, classPerformance, attendanceHistory } = data;
  const filteredAtt = filterClassId
    ? attendanceHistory.filter((a) => a.classId === filterClassId)
    : attendanceHistory;

  const overallAttRate =
    attSummary.total > 0
      ? Math.round(((attSummary.present + attSummary.late) / attSummary.total) * 100)
      : null;

  return (
    <div className="space-y-5">
      {/* Header hồ sơ cá nhân */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
        <Link href="/students" className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 mb-3">
          <ArrowLeft className="w-3.5 h-3.5" /> Quay lại danh sách học sinh
        </Link>

        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
              <User className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{student.fullName}</h1>
                <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  Mã HS: {student.studentCode}
                </span>
                {student.currentGrade && (
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-orange-50 text-orange-700">
                    Khối {student.currentGrade}
                  </span>
                )}
              </div>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs sm:text-sm text-slate-600">
                <div className="flex items-center gap-1.5">
                  <School className="w-4 h-4 text-slate-400" />
                  Trường: <strong>{student.schoolName || "-"}</strong>
                  {student.gender ? ` • ${student.gender}` : ""}
                  {student.dateOfBirth ? ` • SN: ${student.dateOfBirth}` : ""}
                </div>
                <div className="flex items-center gap-1.5">
                  <Phone className="w-4 h-4 text-slate-400" />
                  PH: <strong>{student.contactName || "-"}</strong> ({student.contactPhone || "-"})
                  {student.secondaryPhone ? ` / ${student.secondaryPhone}` : ""}
                </div>
                {student.email && (
                  <div className="flex items-center gap-1.5">
                    <Mail className="w-4 h-4 text-slate-400" /> {student.email}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-400">
            Đang xem với quyền: <strong>{user.role}</strong>
          </div>
        </div>
      </div>

      {/* Tổng quan chuyên cần */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200">
          <div className="text-xs text-slate-500">Tỷ lệ chuyên cần</div>
          <div className="text-2xl font-bold text-orange-600 mt-1">
            {overallAttRate !== null ? `${overallAttRate}%` : "-"}
          </div>
          <div className="text-[11px] text-slate-400">{attSummary.total} buổi đã ghi nhận</div>
        </div>
        <div className="bg-emerald-50 rounded-2xl p-3.5 border border-emerald-200">
          <div className="text-xs text-emerald-700">Có mặt</div>
          <div className="text-2xl font-bold text-emerald-800 mt-1">{attSummary.present}</div>
        </div>
        <div className="bg-amber-50 rounded-2xl p-3.5 border border-amber-200">
          <div className="text-xs text-amber-800">Đi trễ</div>
          <div className="text-2xl font-bold text-amber-800 mt-1">{attSummary.late}</div>
          <div className="text-[11px] text-amber-700">Tổng {attSummary.totalLateMinutes} phút</div>
        </div>
        <div className="bg-sky-50 rounded-2xl p-3.5 border border-sky-200">
          <div className="text-xs text-sky-800">Vắng có phép</div>
          <div className="text-2xl font-bold text-sky-800 mt-1">{attSummary.absentExcused}</div>
        </div>
        <div className="bg-red-50 rounded-2xl p-3.5 border border-red-200">
          <div className="text-xs text-red-700">Vắng không phép</div>
          <div className="text-2xl font-bold text-red-700 mt-1">{attSummary.absentUnexcused}</div>
        </div>
      </div>

      {/* KẾT QUẢ HỌC TẬP, ĐIỂM TRUNG BÌNH & XẾP HẠNG TRONG TỪNG LỚP */}
      <div className="space-y-3">
        <h2 className="font-bold text-slate-900 text-base flex items-center gap-2">
          <Trophy className="w-5 h-5 text-orange-600" />
          Điểm số, Điểm trung bình & Xếp hạng theo từng lớp
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {classPerformance.map((cp) => (
            <div key={cp.classId} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                <div>
                  <Link
                    href={`/classes/${cp.classId}`}
                    className="font-bold text-base text-orange-700 hover:underline flex items-center gap-1.5"
                  >
                    <BookOpen className="w-4 h-4" /> {cp.classCode}
                  </Link>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {cp.subjectName} • {cp.campusName} • Sĩ số: {cp.totalStudentsInClass} HS
                  </div>
                </div>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                    cp.enrollmentStatus === "ACTIVE"
                      ? "bg-emerald-100 text-emerald-800"
                      : cp.enrollmentStatus === "PAUSED"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {cp.enrollmentStatus === "ACTIVE"
                    ? "Đang học"
                    : cp.enrollmentStatus === "PAUSED"
                    ? "Bảo lưu"
                    : "Nghỉ học"}
                </span>
              </div>

              {/* 3 chỉ số nổi bật: ĐTB HS | ĐTB Lớp | Xếp hạng */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-orange-50 border border-orange-200">
                  <div className="text-[11px] text-orange-800 font-medium">Điểm TB HS</div>
                  <div className="text-lg font-extrabold text-orange-700">
                    {cp.myAverage !== null ? cp.myAverage : "-"}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-600 font-medium">TB chung lớp</div>
                  <div className="text-lg font-bold text-slate-800">
                    {cp.classOverallAverage !== null ? cp.classOverallAverage : "-"}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[11px] text-amber-800 font-medium">Xếp hạng lớp</div>
                  <div className="text-lg font-extrabold text-amber-700">
                    {cp.rank !== null ? `#${cp.rank}/${cp.rankedTotal}` : "-"}
                  </div>
                </div>
              </div>

              {/* Danh sách từng bài kiểm tra */}
              {cp.exams.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-2.5 py-1.5">Bài kiểm tra</th>
                        <th className="px-2.5 py-1.5">Ngày</th>
                        <th className="px-2.5 py-1.5 text-center">Điểm HS</th>
                        <th className="px-2.5 py-1.5 text-center">TB lớp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cp.exams.map((ex) => (
                        <tr key={ex.examId}>
                          <td className="px-2.5 py-1.5 font-medium text-slate-800">{ex.title}</td>
                          <td className="px-2.5 py-1.5 text-slate-500">
                            {new Date(ex.examDate).toLocaleDateString("vi-VN")}
                          </td>
                          <td className="px-2.5 py-1.5 text-center font-bold text-orange-700">
                            {ex.isAbsent ? "Vắng thi" : ex.score !== null ? ex.score : "-"}
                          </td>
                          <td className="px-2.5 py-1.5 text-center text-slate-600">
                            {ex.classAverage !== null ? ex.classAverage : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-xs text-slate-400 text-center py-2">
                  Chưa có bài kiểm tra nào trong lớp này.
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* LỊCH SỬ ĐIỂM DANH CHI TIẾT */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-orange-600" />
            Lịch sử điểm danh & BTVN ({filteredAtt.length} buổi)
          </h2>
          <select
            value={filterClassId}
            onChange={(e) => setFilterClassId(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs bg-white"
          >
            <option value="">Tất cả các lớp</option>
            {classPerformance.map((cp) => (
              <option key={cp.classId} value={cp.classId}>
                Lớp {cp.classCode}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-600 uppercase">
              <tr>
                <th className="px-3 py-2.5">Ngày học</th>
                <th className="px-3 py-2.5">Lớp</th>
                <th className="px-3 py-2.5">Điểm danh</th>
                <th className="px-3 py-2.5">BTVN</th>
                <th className="px-3 py-2.5">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAtt.map((a) => {
                const badge = ATT_LABEL[a.status] || { label: a.status, cls: "bg-slate-100" };
                return (
                  <tr key={a.id}>
                    <td className="px-3 py-2.5 text-xs font-medium">
                      {new Date(a.date).toLocaleDateString("vi-VN")}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-xs text-orange-700">{a.classCode}</td>
                    <td className="px-3 py-2.5">
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${badge.cls}`}>
                        {badge.label}
                        {a.status === "LATE" && a.lateMinutes ? ` (${a.lateMinutes}p)` : ""}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">
                      {a.homeworkStatus ? HW_LABEL[a.homeworkStatus] || a.homeworkStatus : "-"}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">{a.note || "-"}</td>
                  </tr>
                );
              })}
              {filteredAtt.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-xs text-slate-400">
                    Chưa có lịch sử điểm danh nào.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function StudentProfilePage() {
  return <AppShell>{(user) => <StudentProfileContent user={user} />}</AppShell>;
}
