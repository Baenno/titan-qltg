"use client";

import { useEffect, useState, useCallback } from "react";
import AppShell, { AuthUser } from "@/components/AppShell";
import { parseTemplateStructure, computeSectionMax } from "@/lib/exam-templates";
import { FolderKanban, Send, CheckCircle2 } from "lucide-react";

interface ExamTemplateItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  structureJson: string;
}

function ExamTemplatesContent({ user }: { user: AuthUser }) {
  const [templates, setTemplates] = useState<ExamTemplateItem[]>([]);
  const [campuses, setCampuses] = useState<Array<{ id: string; name: string }>>([]);
  const [subjects, setSubjects] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [toast, setToast] = useState("");

  const [assignForm, setAssignForm] = useState({
    title: "Kiểm tra Cuối khóa Học kỳ I (2026-2027)",
    examType: "FINAL",
    templateId: "",
    examDate: new Date().toISOString().slice(0, 10),
    campusId: "",
    subjectId: "",
    grade: "",
  });

  const loadAll = useCallback(async () => {
    const [tRes, mRes] = await Promise.all([fetch("/api/exam-templates"), fetch("/api/meta")]);
    const tData = await tRes.json();
    const mData = await mRes.json();
    setTemplates(tData.templates || []);
    setCampuses(mData.campuses || []);
    setSubjects(mData.subjects || []);
    if (tData.templates?.length > 0 && !assignForm.templateId) {
      setAssignForm((f) => ({ ...f, templateId: tData.templates[0].id }));
    }
  }, [assignForm.templateId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleAssignExam(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/exam-templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "assign_exam", ...assignForm }),
    });
    const data = await res.json();
    if (res.ok) {
      setToast(`Đã giao đợt thi kèm biểu mẫu cho ${data.assignedClasses} lớp học!`);
      setTimeout(() => setToast(""), 4000);
    } else {
      alert(data.error || "Không thể giao đợt thi");
    }
  }

  if (user.role === "TA" || user.role === "CONSULTANT") {
    return (
      <div className="bg-white rounded-2xl p-8 text-center text-slate-600 border border-slate-200">
        Kho biểu mẫu thi dành cho Admin, Phòng Giáo vụ và Tổ Quản lý.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {toast}
        </div>
      )}

      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
          <FolderKanban className="w-6 h-6 text-orange-600" />
          Kho Biểu mẫu Điểm thi TITAN EDUCATION
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Lưu trữ 4 mẫu bảng điểm chuẩn (Trắc nghiệm, Tự luận, TN+TL, 4 phần chuẩn mới) và giao hàng loạt cho các lớp/khối
        </p>
      </div>

      {/* Form giao đợt thi gắn biểu mẫu hàng loạt */}
      <form
        onSubmit={handleAssignExam}
        className="bg-white rounded-2xl p-5 border border-orange-200 shadow-sm space-y-4"
      >
        <h2 className="font-bold text-slate-900 flex items-center gap-2">
          <Send className="w-4 h-4 text-orange-600" /> Gửi đợt thi & Biểu mẫu nhập điểm tới các lớp
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Tên đợt thi</label>
            <input
              required
              value={assignForm.title}
              onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Loại kỳ thi</label>
            <select
              value={assignForm.examType}
              onChange={(e) => setAssignForm({ ...assignForm, examType: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
            >
              <option value="MIDTERM">Thi Giữa kỳ</option>
              <option value="FINAL">Thi Cuối khóa / Cuối kỳ</option>
              <option value="REGULAR">Kiểm tra thường xuyên</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Chọn Biểu mẫu bảng điểm</label>
            <select
              value={assignForm.templateId}
              onChange={(e) => setAssignForm({ ...assignForm, templateId: e.target.value })}
              className="w-full px-3 py-2 border border-orange-300 rounded-xl text-sm font-semibold bg-white"
            >
              <option value="">-- Thường xuyên (chỉ 1 cột điểm) --</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Ngày thi</label>
            <input
              type="date"
              value={assignForm.examDate}
              onChange={(e) => setAssignForm({ ...assignForm, examDate: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Chi nhánh áp dụng</label>
            <select
              value={assignForm.campusId}
              onChange={(e) => setAssignForm({ ...assignForm, campusId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
            >
              <option value="">Tất cả 5 chi nhánh</option>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Môn học</label>
            <select
              value={assignForm.subjectId}
              onChange={(e) => setAssignForm({ ...assignForm, subjectId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
            >
              <option value="">Tất cả môn học</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Khối lớp</label>
            <select
              value={assignForm.grade}
              onChange={(e) => setAssignForm({ ...assignForm, grade: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
            >
              <option value="">Tất cả khối</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                <option key={g} value={g}>
                  Khối {g}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-orange-600 text-white font-semibold text-sm hover:bg-orange-700"
            >
              Gửi biểu mẫu tới các lớp
            </button>
          </div>
        </div>
      </form>

      {/* Danh sách 4 biểu mẫu chuẩn trong Kho */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {templates.map((t) => {
          const st = parseTemplateStructure(t.structureJson);
          return (
            <div key={t.id} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-slate-900">{t.name}</h3>
                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-orange-50 text-orange-700">
                  {t.code}
                </span>
              </div>
              {t.description && <p className="text-xs text-slate-500">{t.description}</p>}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {st.sections.map((sec) => (
                  <span
                    key={sec.key}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700"
                  >
                    {sec.label}: {sec.questions.length} ý ({computeSectionMax(sec)}đ)
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ExamTemplatesPage() {
  return <AppShell>{(user) => <ExamTemplatesContent user={user} />}</AppShell>;
}
