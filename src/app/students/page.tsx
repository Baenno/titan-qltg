"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import AppShell, { AuthUser } from "@/components/AppShell";
import { Search, FileSpreadsheet } from "lucide-react";

interface StudentRow {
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
  enrollments: Array<{
    status: string;
    class: { id: string; classCode: string; campus: { name: string } };
  }>;
}

function StudentsContent({ user }: { user: AuthUser }) {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [search, setSearch] = useState("");
  const [grade, setGrade] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "25",
      ...(search ? { search } : {}),
      ...(grade ? { grade } : {}),
    });
    const res = await fetch(`/api/students?${qs.toString()}`);
    const data = await res.json();
    setStudents(data.students || []);
    setTotal(data.pagination?.total || 0);
    setTotalPages(data.pagination?.totalPages || 1);
    setLoading(false);
  }, [page, search, grade]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Danh sách Học sinh</h1>
          <p className="text-sm text-slate-500">
            Tổng {total.toLocaleString("vi-VN")} học sinh (1 mã định danh cố định cho nhiều môn học)
          </p>
        </div>
        {user.role !== "TA" && (
          <a
            href="/api/export?report=students"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
          >
            <FileSpreadsheet className="w-4 h-4" /> Xuất Excel
          </a>
        )}
      </div>

      <div className="bg-white rounded-2xl p-3.5 border border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <div className="relative sm:col-span-3">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo Mã HS, Họ tên, SĐT phụ huynh, Trường đang học..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm"
          />
        </div>
        <select
          value={grade}
          onChange={(e) => {
            setGrade(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
        >
          <option value="">Tất cả khối</option>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
            <option key={g} value={g}>
              Khối {g}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Mã HS</th>
                <th className="px-4 py-3">Họ tên / Ngày sinh</th>
                <th className="px-4 py-3">Trường</th>
                <th className="px-4 py-3">Liên hệ phụ huynh</th>
                <th className="px-4 py-3">Các lớp đang theo học</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Đang tải dữ liệu...
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Không tìm thấy học sinh phù hợp.
                  </td>
                </tr>
              ) : (
                students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                      <Link href={`/students/${s.id}`} className="hover:text-orange-600 hover:underline">
                        {s.studentCode}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/students/${s.id}`} className="font-semibold text-slate-900 hover:text-orange-600 hover:underline">
                        {s.fullName}
                      </Link>
                      <div className="text-xs text-slate-500">
                        {s.gender || ""} {s.dateOfBirth ? `• ${s.dateOfBirth}` : ""}
                        {s.currentGrade ? ` • Khối ${s.currentGrade}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 text-xs">{s.schoolName || "-"}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div className="font-medium text-slate-800">{s.contactName || "-"}</div>
                      <div className="font-mono">{s.contactPhone || ""}</div>
                      {s.secondaryPhone && <div className="text-slate-400">{s.secondaryPhone}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {s.enrollments.map((en) => (
                          <Link
                            key={en.class.id}
                            href={`/classes/${en.class.id}`}
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                              en.status === "ACTIVE"
                                ? "bg-orange-50 text-orange-700 hover:bg-orange-100"
                                : en.status === "PAUSED"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-red-100 text-red-700 line-through"
                            }`}
                          >
                            {en.class.classCode}
                          </Link>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium disabled:opacity-40"
          >
            Trang trước
          </button>
          <span className="text-xs text-slate-600">
            Trang {page} / {totalPages}
          </span>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium disabled:opacity-40"
          >
            Trang sau
          </button>
        </div>
      )}
    </div>
  );
}

export default function StudentsPage() {
  return <AppShell>{(user) => <StudentsContent user={user} />}</AppShell>;
}
