import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [campuses, subjects, teachers, tas] = await Promise.all([
    prisma.campus.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.subject.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
    prisma.teacher.findMany({
      where: { isActive: true },
      include: {
        _count: { select: { classTeachers: true } },
      },
      orderBy: { fullName: "asc" },
    }),
    prisma.user.findMany({
      where: { role: "TA", isActive: true },
      select: { id: true, fullName: true, email: true, phone: true },
      orderBy: { fullName: "asc" },
    }),
  ]);

  return NextResponse.json({ campuses, subjects, teachers, tas });
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const { type } = body;

    if (type === "campus") {
      const campus = await prisma.campus.create({
        data: {
          code: String(body.code).trim().toUpperCase(),
          name: String(body.name).trim(),
          classPrefix: String(body.classPrefix || "").trim(),
          minGrade: Number(body.minGrade || 1),
          maxGrade: Number(body.maxGrade || 12),
        },
      });
      return NextResponse.json({ campus });
    }

    if (type === "subject") {
      const subject = await prisma.subject.create({
        data: {
          code: String(body.code).trim().toUpperCase(),
          name: String(body.name).trim(),
        },
      });
      return NextResponse.json({ subject });
    }

    if (type === "teacher") {
      const teacher = await prisma.teacher.create({
        data: {
          fullName: String(body.fullName).trim(),
          phone: body.phone ? String(body.phone).trim() : null,
          email: body.email ? String(body.email).trim() : null,
          notes: body.notes ? String(body.notes).trim() : null,
        },
      });
      return NextResponse.json({ teacher });
    }

    return NextResponse.json({ error: "Loại danh mục không hợp lệ" }, { status: 400 });
  } catch (err) {
    console.error("Meta create error:", err);
    return NextResponse.json({ error: "Không thể tạo mới (có thể bị trùng mã/tên)" }, { status: 400 });
  }
}
