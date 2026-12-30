"use client";

import { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AppShell, { AuthUser } from "@/components/AppShell";
import { Search, Plus, BookOpen, Users, Clock, X } from "lucide-react";

interface ClassRow {
  id: string;
  classCode: string;
  grade: number;
  shiftCode: string | null;
  daysOfWeek: string | null;
  timeRange: string | null;
  rawTeachers: string | null;
  isSpecialized: boolean;
  campus: { id: string; code: string; name: string };
  subject: { id: string; code: string; name: string };
  tas: Array<{ ta: { id: string; fullName: string; phone: string | null } }>;
  _count: { students: number; sessions: number };
}

interface MetaData {
  campuses: Array<{ id: string; code: string; name: string }>;
  subjects: Array<{ id: string; code: string; name: string }>;
  tas: Array<{ id: string; fullName: string; phone: string | null }>;
}

function ClassesContent({ user }: { user: AuthUser }) {
  const searchParams = useSearchParams();
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [meta, setMeta] = useState<MetaData>({ campuses: [], subjects: [], tas: [] });
  const [campusId, setCampusId] = useState(searchParams.get("campusId") || "");
  const [subjectId, setSubjectId] = useState("");
  const [grade, setGrade] = useState("");
  const [noTA, setNoTA] = useState(false);
  const [myScope, setMyScope] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    classCode: "",
    daysOfWeek: "",
    timeRange: "",
    rawTeachers: "",
    taId: "",
  });
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch("/api/meta")
      .then((r) => r.json())
      .then((d) => setMeta(d));
  }, []);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "24",
      ...(campusId ? { campusId } : {}),
      ...(subjectId ? { subjectId } : {}),
      ...(grade ? { grade } : {}),
      ...(noTA ? { noTA: "true" } : {}),
      ...(myScope ? { myScope: "true" } : {}),
      ...(search ? { search } : {}),
    });
    const res = await fetch(`/api/classes?${qs.toString()}`);
    const data = await res.json();
    setClasses(data.classes || []);
    setTotal(data.pagination?.total || 0);
    setTotalPages(data.pagination?.totalPages || 1);
    setLoading(false);
  }, [page, campusId, subjectId, grade, noTA, myScope, search]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const res = await fetch("/api/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Không thể tạo lớp");
      return;
    }
    setShowCreate(false);
    setForm({ classCode: "", daysOfWeek: "", timeRange: "", rawTeachers: "", taId: "" });
    loadClasses();
  }

  const canCreate = user.role === "ADMIN" || user.role === "ACADEMIC_AFFAIRS";

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            {user.role === "TA" ? "Danh sách lớp của tôi" : "Quản lý Lớp học"}
          </h1>
          <p className="text-sm text-slate-500">Tổng cộng {total} lớp trong phạm vi của bạn</p>
        </div>
        {canCreate && (
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700"
          >
            <Plus className="w-4 h-4" /> Tạo lớp mới
          </button>
        )}
      </div>

      {/* Bộ lọc */}
      <div className="bg-white rounded-2xl p-3.5 border border-slate-200 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm mã lớp, tên giáo viên, trợ giảng..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <select
            value={campusId}
            onChange={(e) => {
              setCampusId(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
          >
            <option value="">Tất cả cơ sở</option>
            {meta.campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={grade}
            onChange={(e) => {
              setGrade(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
          >
            <option value="">Tất cả khối (1–12)</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
              <option key={g} value={g}>
                Khối {g}
              </option>
            ))}
          </select>
          <select
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
          >
            <option value="">Tất cả môn học</option>
            {meta.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>
        </div>

        {user.role !== "TA" && (
          <div className="flex items-center gap-4 flex-wrap pt-1 text-xs">
            <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={noTA}
                onChange={(e) => {
                  setNoTA(e.target.checked);
                  setPage(1);
                }}
              />
              Chỉ hiển thị lớp chưa có Trợ giảng
            </label>
            {user.role === "ACADEMIC_AFFAIRS" && (
              <label className="inline-flex items-center gap-1.5 font-semibold text-orange-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={myScope}
                  onChange={(e) => {
                    setMyScope(e.target.checked);
                    setPage(1);
                  }}
                />
                Chỉ xem lớp tôi trực tiếp phụ trách (theo phân công)
              </label>
            )}
          </div>
        )}
      </div>

      {/* Danh sách lớp dạng thẻ responsive (rất tiện trên mobile) */}
      {loading ? (
        <div className="text-sm text-slate-500 py-8 text-center">Đang tải danh sách lớp...</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {classes.map((cls) => (
            <Link
              key={cls.id}
              href={`/classes/${cls.id}`}
              className="bg-white rounded-2xl p-4 border border-slate-200 hover:border-orange-400 hover:shadow-md transition flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-base text-slate-900 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-orange-600" />
                      {cls.classCode}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {cls.subject.name} • Khối {cls.grade}
                      {cls.isSpecialized ? " • Hệ Chuyên" : ""}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 shrink-0">
                    {cls.campus.name}
                  </span>
                </div>

                <div className="mt-3 space-y-1 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    Thứ {cls.daysOfWeek || "-"} | {cls.timeRange || "Chưa cập nhật giờ"}
                  </div>
                  <div className="truncate">
                    <span className="text-slate-400">GV:</span> {cls.rawTeachers || "Chưa gán"}
                  </div>
                  <div className="truncate">
                    <span className="text-slate-400">TG:</span>{" "}
                    {cls.tas.map((t) => t.ta.fullName).join(", ") || "Chưa gán"}
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <Users className="w-3.5 h-3.5" /> {cls._count.students} học sinh
                </span>
                <span className="font-semibold text-orange-600">Mở lớp →</span>
              </div>
            </Link>
          ))}
          {classes.length === 0 && (
            <div className="col-span-full bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-slate-200">
              Không tìm thấy lớp học nào phù hợp bộ lọc.
            </div>
          )}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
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

      {/* Modal tạo lớp */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg text-slate-900">Tạo lớp học mới</h3>
              <button onClick={() => setShowCreate(false)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mã lớp (tự nhận diện Cơ sở, Khối, Môn, Ca)
                </label>
                <input
                  required
                  value={form.classCode}
                  onChange={(e) => setForm({ ...form, classCode: e.target.value })}
                  placeholder="VD: T10A1, 3_6 CHUYÊN, 1H11U7, 7C1"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Thứ học</label>
                  <input
                    value={form.daysOfWeek}
                    onChange={(e) => setForm({ ...form, daysOfWeek: e.target.value })}
                    placeholder="VD: 3 - 5"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Thời gian</label>
                  <input
                    value={form.timeRange}
                    onChange={(e) => setForm({ ...form, timeRange: e.target.value })}
                    placeholder="VD: 17:45 - 19:15"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Giáo viên đứng lớp (hỗ trợ nhiều GV theo thứ)
                </label>
                <input
                  value={form.rawTeachers}
                  onChange={(e) => setForm({ ...form, rawTeachers: e.target.value })}
                  placeholder="VD: Trần Nhật Quang (3) - Đỗ Trường Giang (5)"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Trợ giảng phụ trách</label>
                <select
                  value={form.taId}
                  onChange={(e) => setForm({ ...form, taId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                >
                  <option value="">-- Chọn sau --</option>
                  {meta.tas.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} {t.phone ? `(${t.phone})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              {err && <div className="text-xs text-red-600">{err}</div>}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-orange-600 text-white font-semibold text-sm hover:bg-orange-700"
              >
                Tạo lớp
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ClassesPage() {
  return (
    <AppShell>
      {(user) => (
        <Suspense fallback={<div className="text-sm text-slate-500">Đang tải...</div>}>
          <ClassesContent user={user} />
        </Suspense>
      )}
    </AppShell>
  );
}
