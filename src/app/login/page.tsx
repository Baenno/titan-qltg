"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Mail, LogIn, Sparkles } from "lucide-react";

const DEMO_ACCOUNTS = [
  { label: "Admin", email: "admin@titan.edu.vn", pass: "Admin@123", color: "bg-slate-800 text-white" },
  { label: "Giáo vụ (K.Oanh)", email: "k.oanh@titan.edu.vn", pass: "Giaovu@123", color: "bg-indigo-600 text-white" },
  { label: "Tổ QL (Đ.Linh)", email: "d.linh@titan.edu.vn", pass: "Quanly@123", color: "bg-emerald-600 text-white" },
  { label: "Tư vấn (PNT)", email: "tuvan.pnt@titan.edu.vn", pass: "Tuvan@123", color: "bg-sky-600 text-white" },
  { label: "Trợ giảng 01 (Demo)", email: "ta01@demo.titan.local", pass: "Trogiang@123", color: "bg-orange-600 text-white" },
  { label: "Giáo vụ (V.Giau)", email: "v.giau@titan.edu.vn", pass: "Giaovu@123", color: "bg-purple-600 text-white" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Đăng nhập thất bại");
        setLoading(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Không thể kết nối máy chủ");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 via-white to-amber-50 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-orange-100 p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <img
            src="/logo-titan-badge.png"
            alt="TITAN EDUCATION"
            className="w-28 h-28 object-contain mb-3"
          />
          <h1 className="text-2xl font-extrabold tracking-tight text-orange-600">TITAN EDUCATION</h1>
          <p className="text-sm text-slate-500 mt-1">
            Hệ thống Quản lý Trợ giảng, Lớp học & Học sinh
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email đăng nhập</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@titan.edu.vn"
                className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Mật khẩu</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white font-semibold rounded-xl flex items-center justify-center gap-2 transition shadow-sm shadow-orange-200"
          >
            <LogIn className="w-4 h-4" />
            {loading ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-2.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Tài khoản chạy thử nhanh (1 chạm để điền):
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword(acc.pass);
                }}
                className={`text-xs font-medium px-3 py-2 rounded-lg transition opacity-90 hover:opacity-100 text-left ${acc.color}`}
              >
                <div className="font-semibold">{acc.label}</div>
                <div className="text-[11px] opacity-85 truncate">{acc.email}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
