import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessClass } from "@/lib/scope";
import type { SessionStatus } from "@prisma/client";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { id } = await context.params;
  if (!(await canAccessClass(auth.user.id, auth.user.role, id))) {
    return NextResponse.json({ error: "Không có quyền truy cập lớp này" }, { status: 403 });
  }

  const sessions = await prisma.classSession.findMany({
    where: { classId: id },
    include: {
      teacher: { select: { id: true, fullName: true } },
      ta: { select: { id: true, fullName: true } },
      _count: { select: { attendances: true, homeworks: true } },
    },
    orderBy: { sessionDate: "desc" },
    take: 50,
  });

  return NextResponse.json({ sessions });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { id } = await context.params;
  if (!(await canAccessClass(auth.user.id, auth.user.role, id))) {
    return NextResponse.json({ error: "Không có quyền truy cập lớp này" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const cls = await prisma.class.findUnique({ where: { id } });
    if (!cls) return NextResponse.json({ error: "Không tìm thấy lớp" }, { status: 404 });

    // Nếu cập nhật trạng thái buổi học đã có (VD: đánh dấu nghỉ)
    if (body.sessionId && body.status) {
      const updated = await prisma.classSession.update({
        where: { id: body.sessionId },
        data: {
          status: body.status as SessionStatus,
          note: body.note ?? undefined,
          topic: body.topic ?? undefined,
        },
      });
      return NextResponse.json({ session: updated });
    }

    const sessionDate = body.sessionDate ? new Date(body.sessionDate) : new Date();

    const session = await prisma.classSession.create({
      data: {
        classId: id,
        sessionDate,
        timeRange: body.timeRange || cls.timeRange || null,
        teacherId: body.teacherId || null,
        taId: body.taId || (auth.user.role === "TA" ? auth.user.id : null),
        status: (body.status as SessionStatus) || "SCHEDULED",
        makeupForSessionId: body.makeupForSessionId || null,
        topic: body.topic || null,
        note: body.note || null,
      },
    });

    return NextResponse.json({ session });
  } catch (err) {
    console.error("Create session error:", err);
    return NextResponse.json({ error: "Không thể tạo buổi học" }, { status: 400 });
  }
}
