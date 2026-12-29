"use client";

import { useState } from "react";
import AppShell, { AuthUser } from "@/components/AppShell";
import { Upload, Download, CheckCircle2, AlertTriangle, FileSpreadsheet } from "lucide-react";

type ImportType = "tas" | "classes" | "students";

interface ImportResult {
  mode: string;
  totalRows: number;
  importedCount: number;
  errors: string[];
  preview: Array<Record<string, unknown>>;
  createdAccounts?: Array<{ fullName: string; email: string; tempPassword: string }>;
}

const STEPS: Array<{
  type: ImportType;
  step: string;
  title: string;
  desc: string;
  cols: string;
}> = [
  {
    type: "tas",
    step: "Bước 1",
    title: "Nạp Danh sách Trợ giảng",
    desc: "Tự tạo tài khoản đăng nhập bằng Email, sinh mật khẩu tạm và lưu SĐT để ghép lớp ở Bước 2.",
    cols: "Họ tên trợ giảng, Số điện thoại, Email, Năm sinh, Địa chỉ thường trú, Địa chỉ tạm trú, Trường ĐH đang theo học, Chuyên ngành",
  },
  {
    type: "classes",
    step: "Bước 2",
    title: "Nạp Danh sách Lớp học & Phân công",
    desc: "Tự nhận diện Cơ sở, Khối, Môn, Ca từ Mã lớp; tách nhiều Giáo viên theo thứ; tự ghép Trợ giảng qua SĐT TG.",
    cols: "MÔN HỌC, LỚP, GIÁO VIÊN, THỨ, THỜI GIAN, TRỢ GIẢNG, SĐT TG",
  },
  {
    type: "students",
    step: "Bước 3",
    title: "Nạp Danh sách Học sinh (10.000+ HS)",
    desc: "Giữ nguyên Mã HS cố định (kể cả số 0 đầu), tự gom 1 HS học nhiều môn vào cùng 1 hồ sơ.",
    cols: "Mã HS, Họ tên, Giới tính, Ngày sinh, Trường đang học, Người liên hệ, Điện thoại người liên hệ, SĐT còn lại, Email, Mã lớp",
  },
];

function ImportContent({ user }: { user: AuthUser }) {
  const [selectedType, setSelectedType] = useState<ImportType>("tas");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");

  if (user.role !== "ADMIN" && user.role !== "ACADEMIC_AFFAIRS") {
    return (
      <div className="bg-white rounded-2xl p-8 text-center text-slate-600 border border-slate-200">
        Chỉ Admin và Phòng Giáo vụ mới có quyền Import / Export dữ liệu.
      </div>
    );
  }

  async function runImport(mode: "preview" | "commit") {
    if (!file) {
      setError("Vui lòng chọn file Excel (.xlsx) trước");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("type", selectedType);
      fd.append("mode", mode);

      const res = await fetch("/api/import", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Lỗi xử lý file Excel");
      } else {
        setResult(data);
      }
    } catch {
      setError("Lỗi kết nối khi tải file lên");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Import / Export dữ liệu Excel</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Hỗ trợ nạp thẳng 3 file Excel hiện có của trung tâm theo thứ tự 1 → 2 → 3
        </p>
      </div>

      {/* 3 bước chọn loại Import */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {STEPS.map((s) => (
          <div
            key={s.type}
            onClick={() => {
              setSelectedType(s.type);
              setResult(null);
              setError("");
            }}
            className={`cursor-pointer rounded-2xl p-4 border-2 transition flex flex-col justify-between gap-3 ${
              selectedType === s.type
                ? "border-orange-600 bg-orange-50/40"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-orange-600 text-white">
                {s.step}
              </span>
              <h3 className="font-bold text-slate-900 mt-2">{s.title}</h3>
              <p className="text-xs text-slate-600 mt-1">{s.desc}</p>
              <div className="text-[11px] text-slate-500 mt-2 bg-slate-100 p-2 rounded-lg">
                <strong>Cột hỗ trợ:</strong> {s.cols}
              </div>
            </div>
            <a
              href={`/api/export?template=${s.type}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
            >
              <Download className="w-3.5 h-3.5" /> Tải file Excel mẫu
            </a>
          </div>
        ))}
      </div>

      {/* Khu vực tải file lên */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <input
            type="file"
            accept=".xlsx"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null);
              setResult(null);
            }}
            className="flex-1 text-sm text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-orange-50 file:text-orange-700 hover:file:bg-orange-100"
          />
          <div className="flex gap-2">
            <button
              disabled={loading || !file}
              onClick={() => runImport("preview")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-orange-600 text-orange-600 text-sm font-semibold hover:bg-orange-50 disabled:opacity-40"
            >
              <Upload className="w-4 h-4" /> 1. Kiểm tra trước (Preview)
            </button>
            <button
              disabled={loading || !file}
              onClick={() => runImport("commit")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 disabled:opacity-40"
            >
              <CheckCircle2 className="w-4 h-4" /> {loading ? "Đang xử lý..." : "2. Xác nhận nạp vào DB"}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-4 pt-2 border-t border-slate-100">
            <div
              className={`p-3.5 rounded-xl border text-sm font-medium ${
                result.mode === "commit"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-orange-50 border-orange-200 text-orange-800"
              }`}
            >
              {result.mode === "commit"
                ? `Đã nạp thành công ${result.importedCount} / ${result.totalRows} dòng vào hệ thống!`
                : `Xem trước: tìm thấy ${result.totalRows} dòng dữ liệu (${result.importedCount} dòng hợp lệ).`}
            </div>

            {result.errors.length > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" /> Cảnh báo / Dòng cần lưu ý ({result.errors.length}):
                </div>
                {result.errors.slice(0, 15).map((e, i) => (
                  <div key={i}>• {e}</div>
                ))}
              </div>
            )}

            {/* Bảng mật khẩu tạm vừa cấp cho Trợ giảng mới */}
            {result.createdAccounts && result.createdAccounts.length > 0 && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="font-bold text-sm text-emerald-900">
                    Danh sách tài khoản Trợ giảng mới tạo & Mật khẩu tạm ({result.createdAccounts.length} TK):
                  </div>
                  <a
                    href="/api/export?report=ta_credentials"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 w-fit"
                  >
                    <Download className="w-3.5 h-3.5" /> Tải file Excel mật khẩu tạm (.xlsx)
                  </a>
                </div>
                <div className="overflow-x-auto bg-white rounded-xl border border-emerald-200">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-emerald-100/50">
                      <tr>
                        <th className="px-3 py-2">Họ tên</th>
                        <th className="px-3 py-2">Email</th>
                        <th className="px-3 py-2">Mật khẩu tạm</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {result.createdAccounts.map((acc, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2 font-medium">{acc.fullName}</td>
                          <td className="px-3 py-2 font-mono">{acc.email}</td>
                          <td className="px-3 py-2 font-mono font-bold text-orange-700">{acc.tempPassword}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Bảng xem trước */}
            {result.preview.length > 0 && (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 uppercase text-slate-600">
                    <tr>
                      {Object.keys(result.preview[0]).map((k) => (
                        <th key={k} className="px-3 py-2">
                          {k}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.preview.map((row, idx) => (
                      <tr key={idx}>
                        {Object.values(row).map((v, j) => (
                          <td key={j} className="px-3 py-2 whitespace-nowrap">
                            {String(v ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Khu vực Xuất báo cáo Excel */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200">
        <h2 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
          <FileSpreadsheet className="w-5 h-5 text-emerald-600" /> Xuất báo cáo Excel tổng hợp
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <a
            href="/api/export?report=ta_credentials"
            className="px-4 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700"
          >
            Tải Excel Tài khoản & Mật khẩu tạm TG
          </a>
          <a
            href="/api/export?report=attendance"
            className="px-4 py-2.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-sm font-semibold hover:bg-emerald-100"
          >
            Xuất Điểm danh & BTVN
          </a>
          <a
            href="/api/export?report=tasks"
            className="px-4 py-2.5 rounded-xl bg-orange-50 text-orange-800 border border-orange-200 text-sm font-semibold hover:bg-orange-100"
          >
            Xuất Tiến độ Nhiệm vụ TG
          </a>
          <a
            href="/api/export?report=students"
            className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-800 border border-slate-200 text-sm font-semibold hover:bg-slate-200"
          >
            Xuất Danh sách Học sinh
          </a>
        </div>
      </div>
    </div>
  );
}

export default function ImportPage() {
  return <AppShell>{(user) => <ImportContent user={user} />}</AppShell>;
}
