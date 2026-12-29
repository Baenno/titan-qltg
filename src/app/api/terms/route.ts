import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let terms = await prisma.academicTerm.findMany({
    orderBy: [{ isCurrent: "desc" }, { week1StartDate: "desc" }],
  });

  // Nếu chưa cài đặt học kỳ nào, tự tạo mặc định 1 học kỳ để hệ thống chọn tuần ngay
  if (terms.length === 0) {
    const now = new Date();
    const day = now.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    const monday = new Date(now);
    monday.setDate(now.getDate() + diffToMon);
    monday.setHours(0, 0, 0, 0);

    const created = await prisma.academicTerm.create({
      data: {
        name: "Học kỳ 1 (2026-2027)",
        week1StartDate: monday,
        totalWeeks: 20,
        isCurrent: true,
      },
    });
    terms = [created];
  }

  const currentTerm = terms.find((t) => t.isCurrent) || terms[0];
  return NextResponse.json({ terms, currentTerm });
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    const week1StartDate = body.week1StartDate ? new Date(body.week1StartDate) : null;
    const totalWeeks = Math.min(52, Math.max(1, Number(body.totalWeeks || 20)));
    const isCurrent = body.isCurrent !== false;

    if (!name || !week1StartDate) {
      return NextResponse.json({ error: "Vui lòng nhập tên học kỳ và ngày bắt đầu Tuần 1" }, { status: 400 });
    }

    if (isCurrent) {
      await prisma.academicTerm.updateMany({ data: { isCurrent: false } });
    }

    const term = await prisma.academicTerm.create({
      data: { name, week1StartDate, totalWeeks, isCurrent },
    });

    return NextResponse.json({ term });
  } catch (err) {
    console.error("Create term error:", err);
    return NextResponse.json({ error: "Không thể tạo học kỳ" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const { id } = body;
    if (!id) return NextResponse.json({ error: "Thiếu ID học kỳ" }, { status: 400 });

    if (body.isCurrent) {
      await prisma.academicTerm.updateMany({ data: { isCurrent: false } });
    }

    const term = await prisma.academicTerm.update({
      where: { id },
      data: {
        ...(body.name ? { name: String(body.name).trim() } : {}),
        ...(body.week1StartDate ? { week1StartDate: new Date(body.week1StartDate) } : {}),
        ...(body.totalWeeks ? { totalWeeks: Number(body.totalWeeks) } : {}),
        ...(body.isCurrent !== undefined ? { isCurrent: Boolean(body.isCurrent) } : {}),
      },
    });
    return NextResponse.json({ term });
  } catch (err) {
    console.error("Update term error:", err);
    return NextResponse.json({ error: "Không thể cập nhật học kỳ" }, { status: 400 });
  }
}
