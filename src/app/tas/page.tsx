"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import AppShell, { AuthUser } from "@/components/AppShell";
import { UserSearch, Search, Phone, MapPin, BookOpen, AlertTriangle, CheckCircle2 } from "lucide-react";

interface TARow {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  birthYear: number | null;
  permanentAddress: string | null;
  temporaryAddress: string | null;
  university: string | null;
  major: string | null;
  classes: Array<{ id: string; classCode: string; campus: { name: string; code: string } }>;
  attendance: {
    totalShifts: number;
    absentShifts: number;
    lateShifts: number;
    absencePct: number;
    monthKey: string;
  };
  tasks: { totalTasks: number; doneTasks: number; overdueTasks: number };
}

function TAsContent({ user }: { user: AuthUser }) {
  const [tas, setTas] = useState<TARow[]>([]);
  const [campuses, setCampuses] = useState<Array<{ id: string; name: string }>>([]);
  const [search, setSearch] = useState("");
  const [campusId, setCampusId] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/meta")
      .then((r) => r.json())
      .then((d) => setCampuses(d.campuses || []));
  }, []);

  const loadTAs = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams({
      ...(search ? { search } : {}),
      ...(campusId ? { campusId } : {}),
    });
    const res = await fetch(`/api/tas?${qs.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setTas(data.tas || []);
    }
    setLoading(false);
  }, [search, campusId]);

  useEffect(() => {
    loadTAs();
  }, [loadTAs]);

  if (user.role === "TA") {
    return (
      <div className="bg-white rounded-2xl p-8 text-center text-slate-600 border border-slate-200">
        Mục này dành cho Phòng Giáo vụ, Tổ Quản lý và Tư vấn cơ sở.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
          <UserSearch className="w-6 h-6 text-orange-600" />
          Tra cứu Hồ sơ Trợ giảng ({tas.length})
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Tìm nhanh tên, SĐT, địa chỉ, các lớp đang trợ giảng, tình hình chuyên cần và tiến độ nhiệm vụ
        </p>
      </div>

      <div className="bg-white rounded-2xl p-3.5 border border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <div className="relative sm:col-span-3">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo họ tên, SĐT, email, địa chỉ, trường đại học..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm"
          />
        </div>
        <select
          value={campusId}
          onChange={(e) => setCampusId(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
        >
          <option value="">Tất cả chi nhánh</option>
          {campuses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="text-sm text-slate-500 text-center py-8">Đang tải danh sách Trợ giảng...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {tas.map((t) => (
            <Link
              key={t.id}
              href={`/tas/${t.id}`}
              className="bg-white rounded-2xl p-4 border border-slate-200 hover:border-orange-400 hover:shadow-md transition flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 text-base">{t.fullName}</div>
                    <div className="text-xs text-slate-500">{t.email}</div>
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      t.attendance.absencePct > 10
                        ? "bg-red-100 text-red-700"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    Vắng {t.attendance.absencePct}%
                  </span>
                </div>

                <div className="text-xs text-slate-600 space-y-1 pt-1">
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span className="font-mono font-medium">{t.phone || "Chưa có SĐT"}</span>
                    {t.university && <span className="text-slate-400 truncate">• {t.university}</span>}
                  </div>
                  {(t.temporaryAddress || t.permanentAddress) && (
                    <div className="flex items-center gap-1.5 truncate">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{t.temporaryAddress || t.permanentAddress}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-1 pt-1">
                  {t.classes.slice(0, 5).map((c) => (
                    <span
                      key={c.id}
                      className="text-[10px] font-semibold px-2 py-0.5 rounded bg-orange-50 text-orange-700"
                    >
                      {c.classCode}
                    </span>
                  ))}
                  {t.classes.length > 5 && (
                    <span className="text-[10px] text-slate-500">+{t.classes.length - 5} lớp</span>
                  )}
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <BookOpen className="w-3.5 h-3.5 text-orange-500" /> {t.classes.length} lớp
                </span>
                <span className="inline-flex items-center gap-1.5">
                  {t.tasks.overdueTasks > 0 ? (
                    <span className="text-red-600 font-semibold inline-flex items-center gap-0.5">
                      <AlertTriangle className="w-3.5 h-3.5" /> {t.tasks.overdueTasks} trễ hạn
                    </span>
                  ) : (
                    <span className="text-emerald-700 font-medium inline-flex items-center gap-0.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {t.tasks.doneTasks}/{t.tasks.totalTasks} việc
                    </span>
                  )}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function TAsPage() {
  return <AppShell>{(user) => <TAsContent user={user} />}</AppShell>;
}
