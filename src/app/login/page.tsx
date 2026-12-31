"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Mail, LogIn, Sparkles } from "lucide-react";

interface QuickAccount {
  label: string;
  sub?: string;
  email: string;
  pass: string;
}

const LOCAL_GROUPS: Array<{ title: string; badgeCls: string; accounts: QuickAccount[] }> = [
  {
    title: "Admin & Phòng Giáo vụ (4)",
    badgeCls: "bg-slate-800 text-white hover:bg-slate-900",
    accounts: [
      { label: "Admin", sub: "Toàn quyền", email: "admin@titan.edu.vn", pass: "Admin@123" },
      { label: "V.Giau", sub: "Phòng Giáo vụ", email: "v.giau@titan.edu.vn", pass: "Giaovu@123" },
      { label: "K.Oanh", sub: "Giáo vụ + Phạm vi riêng", email: "k.oanh@titan.edu.vn", pass: "Giaovu@123" },
      { label: "H.Anh", sub: "Giáo vụ + Phạm vi riêng", email: "h.anh@titan.edu.vn", pass: "Giaovu@123" },
    ],
  },
  {
    title: "Tổ Quản lý (7)",
    badgeCls: "bg-emerald-600 text-white hover:bg-emerald-700",
    accounts: [
      { label: "Đ.Linh", sub: "Toán XH, Chuyên GV", email: "d.linh@titan.edu.vn", pass: "Quanly@123" },
      { label: "M.Nhân", sub: "KH 6,9 & Lý 10-12", email: "m.nhan@titan.edu.vn", pass: "Quanly@123" },
      { label: "P.Thao", sub: "Toán 6, 7 PNT", email: "p.thao@titan.edu.vn", pass: "Quanly@123" },
      { label: "P.Thuy", sub: "KH 7,8 & Hóa 10-12", email: "p.thuy@titan.edu.vn", pass: "Quanly@123" },
      { label: "N.Sang", sub: "Toán 9 PNT, 12 DBP", email: "n.sang@titan.edu.vn", pass: "Quanly@123" },
      { label: "T.Dieu", sub: "Toán 8 PNT, LDH", email: "t.dieu@titan.edu.vn", pass: "Quanly@123" },
      { label: "A.Tuan", sub: "Toán 10,11 DBP, IQ PNT", email: "a.tuan@titan.edu.vn", pass: "Quanly@123" },
    ],
  },
  {
    title: "Tư vấn 5 cơ sở (5)",
    badgeCls: "bg-sky-600 text-white hover:bg-sky-700",
    accounts: [
      { label: "TV.PNT", sub: "Phạm Ngọc Thạch", email: "tuvan.pnt@titan.edu.vn", pass: "Tuvan@123" },
      { label: "TV.DBP", sub: "Điện Biên Phủ", email: "tuvan.dbp@titan.edu.vn", pass: "Tuvan@123" },
      { label: "TV.XH", sub: "Xuân Hồng", email: "tuvan.xh@titan.edu.vn", pass: "Tuvan@123" },
      { label: "TV.LDH", sub: "Lê Đại Hành", email: "tuvan.ldh@titan.edu.vn", pass: "Tuvan@123" },
      { label: "TV.GV", sub: "Gò Vấp", email: "tuvan.gv@titan.edu.vn", pass: "Tuvan@123" },
    ],
  },
  {
    title: "Trợ giảng tiêu biểu — 5 cơ sở (15)",
    badgeCls: "bg-orange-600 text-white hover:bg-orange-700",
    accounts: [
      { label: "TG.57 (PNT)", sub: "Toán", email: "ta57@demo.titan.local", pass: "Trogiang@123" },
      { label: "TG.128 (PNT)", sub: "KHTN", email: "ta128@demo.titan.local", pass: "Trogiang@123" },
      { label: "TG.157 (PNT)", sub: "Tiếng Anh", email: "ta157@demo.titan.local", pass: "Trogiang@123" },
      { label: "TG.35 (DBP)", sub: "Toán 12", email: "ta35@demo.titan.local", pass: "Trogiang@123" },
      { label: "TG.103 (DBP)", sub: "Hóa + Lý", email: "ta103@demo.titan.local", pass: "Trogiang@123" },
      { label: "TG.154 (DBP)", sub: "Tiếng Anh", email: "ta154@demo.titan.local", pass: "Trogiang@123" },
      { label: "TG.140 (XH)", sub: "Hóa + KH", email: "ta140@demo.titan.local", pass: "Trogiang@123" },
      { label: "TG.142 (XH)", sub: "Hóa + KH + Lý", email: "ta142@demo.titan.local", pass: "Trogiang@123" },
      { label: "TG.170 (XH)", sub: "Ngữ Văn", email: "ta170@demo.titan.local", pass: "Trogiang@123" },
      { label: "TG.07 (LDH)", sub: "Toán", email: "ta07@demo.titan.local", pass: "Trogiang@123" },
      { label: "TG.119 (LDH)", sub: "Hóa + Lý", email: "ta119@demo.titan.local", pass: "Trogiang@123" },
      { label: "TG.165 (LDH)", sub: "Ngữ Văn", email: "ta165@demo.titan.local", pass: "Trogiang@123" },
      { label: "TG.01 (GV)", sub: "Toán (có cảnh báo)", email: "ta01@demo.titan.local", pass: "Trogiang@123" },
      { label: "TG.114 (GV)", sub: "Hóa + KH", email: "ta114@demo.titan.local", pass: "Trogiang@123" },
      { label: "TG.115 (GV)", sub: "KH + Lý", email: "ta115@demo.titan.local", pass: "Trogiang@123" },
    ],
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [isLocalHost, setIsLocalHost] = useState(false);

  useEffect(() => {
    const h = window.location.hostname;
    setIsLocalHost(h === "localhost" || h === "127.0.0.1");
  }, []);

  async function doLogin(loginEmail: string, loginPassword: string) {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await doLogin(email, password);
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 via-white to-amber-50 p-4">
      <div
        className={`w-full ${
          isLocalHost ? "max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-start" : "max-w-md"
        }`}
      >
        <div
          className={`bg-white rounded-2xl shadow-xl border border-orange-100 p-6 sm:p-8 ${
            isLocalHost ? "lg:col-span-5" : ""
          }`}
        >
          <div className="flex flex-col items-center text-center mb-6">
            <img
              src="/logo-titan-badge.png"
              alt="TITAN EDUCATION"
              className="w-28 h-28 object-contain mb-3"
            />
            <h1 className="text-2xl font-extrabold tracking-tight text-orange-600">
              TITAN EDUCATION
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Hệ thống Quản lý Trợ giảng, Lớp học &amp; Học sinh
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Email đăng nhập
              </label>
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
        </div>

        {/* Khung đăng nhập nhanh CHỈ HIỂN THỊ khi mở trực tiếp trên máy Local (localhost / 127.0.0.1) */}
        {isLocalHost && (
          <div className="lg:col-span-7 bg-white rounded-2xl shadow-xl border border-orange-100 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Đăng nhập nhanh (chế độ Local — bấm 1 chạm vào thẳng)
              </div>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                Chỉ hiện trên máy cá nhân
              </span>
            </div>

            {LOCAL_GROUPS.map((grp) => (
              <div key={grp.title} className="space-y-1.5">
                <div className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                  {grp.title}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {grp.accounts.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword(acc.pass);
                        doLogin(acc.email, acc.pass);
                      }}
                      className={`text-left px-2.5 py-2 rounded-xl transition disabled:opacity-50 ${grp.badgeCls}`}
                    >
                      <div className="text-xs font-bold leading-tight">{acc.label}</div>
                      {acc.sub && (
                        <div className="text-[10px] opacity-85 truncate mt-0.5">{acc.sub}</div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
