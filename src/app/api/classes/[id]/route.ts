import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessClass, isAdminOrAcademic } from "@/lib/scope";
import { parseTeachersField } from "@/lib/class-parser";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const allowed = await canAccessClass(auth.user.id, auth.user.role, id);
  if (!allowed) {
    return NextResponse.json({ error: "Bạn không có quyền xem lớp này" }, { status: 403 });
  }

  const cls = await prisma.class.findUnique({
    where: { id },
    include: {
      campus: true,
      subject: true,
      teachers: { include: { teacher: true } },
      tas: {
        include: {
          ta: {
            select: { id: true, fullName: true, email: true, phone: true, university: true },
          },
        },
      },
      substitutes: {
        where: { isActive: true },
        include: {
          substituteTa: { select: { id: true, fullName: true, email: true, phone: true } },
          replacedTa: { select: { id: true, fullName: true } },
          assignedBy: { select: { id: true, fullName: true, role: true } },
        },
        orderBy: { startDate: "desc" },
      },
      students: {
        include: { student: true },
        orderBy: [{ status: "asc" }, { student: { fullName: "asc" } }],
      },
      sessions: {
        include: {
          teacher: { select: { id: true, fullName: true } },
          ta: { select: { id: true, fullName: true } },
          _count: { select: { attendances: true, homeworks: true } },
        },
        orderBy: { sessionDate: "desc" },
        take: 30,
      },
      exams: {
        include: { _count: { select: { scores: true } } },
        orderBy: { examDate: "desc" },
      },
    },
  });

  if (!cls) {
    return NextResponse.json({ error: "Không tìm thấy lớp học" }, { status: 404 });
  }

  return NextResponse.json({ class: cls });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  if (!isAdminOrAcademic(auth.user.role) && auth.user.role !== "MANAGEMENT_TEAM") {
    return NextResponse.json({ error: "Bạn không có quyền chỉnh sửa lớp" }, { status: 403 });
  }

  const { id } = await context.params;
  const allowed = await canAccessClass(auth.user.id, auth.user.role, id);
  if (!allowed) {
    return NextResponse.json({ error: "Bạn không có quyền với lớp này" }, { status: 403 });
  }

  try {
    const body = await req.json();

    await prisma.class.update({
      where: { id },
      data: {
        ...(body.daysOfWeek !== undefined ? { daysOfWeek: body.daysOfWeek || null } : {}),
        ...(body.timeRange !== undefined ? { timeRange: body.timeRange || null } : {}),
        ...(body.rawTeachers !== undefined ? { rawTeachers: body.rawTeachers || null } : {}),
      },
    });

    if (Array.isArray(body.taIds)) {
      await prisma.$transaction([
        prisma.classTA.deleteMany({ where: { classId: id } }),
        prisma.classTA.createMany({
          data: body.taIds.map((taId: string, idx: number) => ({
            classId: id,
            taId,
            isPrimary: idx === 0,
          })),
        }),
      ]);
    }

    if (body.rawTeachers !== undefined) {
      await prisma.classTeacher.deleteMany({ where: { classId: id } });
      const parsedTeachers = parseTeachersField(String(body.rawTeachers || ""));
      for (const pt of parsedTeachers) {
        const teacher = await prisma.teacher.upsert({
          where: { fullName: pt.fullName },
          update: {},
          create: { fullName: pt.fullName },
        });
        await prisma.classTeacher.upsert({
          where: {
            classId_teacherId_dayLabel: {
              classId: id,
              teacherId: teacher.id,
              dayLabel: pt.dayLabel || "",
            },
          },
          update: {},
          create: {
            classId: id,
            teacherId: teacher.id,
            dayLabel: pt.dayLabel || "",
          },
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update class error:", err);
    return NextResponse.json({ error: "Lỗi cập nhật thông tin lớp" }, { status: 400 });
  }
}
