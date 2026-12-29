import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TITAN EDUCATION | Hệ thống Quản lý Trợ giảng & Lớp học",
  description: "Hệ thống quản lý nhân sự, trợ giảng, lớp học, điểm danh và bài tập - TITAN EDUCATION",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
