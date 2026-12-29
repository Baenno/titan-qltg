import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessClass } from "@/lib/scope";
import type { AttendanceStatus, HomeworkStatus } from "@prisma/client";

export async function GET(
  _req: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { sessionId } = await context.params;
  const session = await prisma.classSession.findUnique({
    where: { id: sessionId },
    include: {
      class: { select: { id: true, classCode: true, timeRange: true, campus: { select: { name: true } } } },
      teacher: { select: { id: true, fullName: true } },
    },
  });

  if (!session) {
    return NextResponse.json({ error: "Không tìm thấy buổi học" }, { status: 404 });
  }

  if (!(await canAccessClass(auth.user.id, auth.user.role, session.classId))) {
    return NextResponse.json({ error: "Không có quyền truy cập buổi học này" }, { status: 403 });
  }

  const [enrollments, attendances, homeworks] = await Promise.all([
    prisma.classStudent.findMany({
      where: { classId: session.classId },
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            fullName: true,
            contactPhone: true,
            schoolName: true,
          },
        },
      },
      orderBy: [{ status: "asc" }, { student: { fullName: "asc" } }],
    }),
    prisma.attendance.findMany({ where: { sessionId } }),
    prisma.homeworkRecord.findMany({ where: { sessionId } }),
  ]);

  const attMap = new Map(attendances.map((a) => [a.studentId, a]));
  const hwMap = new Map(homeworks.map((h) => [h.studentId, h]));

  const rows = enrollments.map((e) => {
    const att = attMap.get(e.studentId);
    const hw = hwMap.get(e.studentId);
    return {
      studentId: e.studentId,
      studentCode: e.student.studentCode,
      fullName: e.student.fullName,
      contactPhone: e.student.contactPhone,
      enrollmentStatus: e.status,
      attendanceStatus: att?.status || "PRESENT",
      lateMinutes: att?.lateMinutes ?? null,
      attendanceNote: att?.note || "",
      homeworkStatus: hw?.status || "COMPLETED",
      homeworkNote: hw?.note || "",
      hasRecord: Boolean(att),
    };
  });

  return NextResponse.json({ session, rows });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { sessionId } = await context.params;
  const session = await prisma.classSession.findUnique({ where: { id: sessionId } });
  if (!session) {
    return NextResponse.json({ error: "Không tìm thấy buổi học" }, { status: 404 });
  }
  if (!(await canAccessClass(auth.user.id, auth.user.role, session.classId))) {
    return NextResponse.json({ error: "Không có quyền lưu điểm danh lớp này" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const items: Array<{
      studentId: string;
      attendanceStatus: AttendanceStatus;
      lateMinutes?: number | null;
      attendanceNote?: string;
      homeworkStatus?: HomeworkStatus;
      homeworkNote?: string;
    }> = Array.isArray(body.items) ? body.items : [];

    const ops = [];
    for (const item of items) {
      ops.push(
        prisma.attendance.upsert({
          where: { sessionId_studentId: { sessionId, studentId: item.studentId } },
          update: {
            status: item.attendanceStatus,
            lateMinutes: item.attendanceStatus === "LATE" ? Number(item.lateMinutes || 5) : null,
            note: item.attendanceNote || null,
            recordedById: auth.user.id,
          },
          create: {
            sessionId,
            studentId: item.studentId,
            status: item.attendanceStatus,
            lateMinutes: item.attendanceStatus === "LATE" ? Number(item.lateMinutes || 5) : null,
            note: item.attendanceNote || null,
            recordedById: auth.user.id,
          },
        })
      );

      if (item.homeworkStatus) {
        ops.push(
          prisma.homeworkRecord.upsert({
            where: { sessionId_studentId: { sessionId, studentId: item.studentId } },
            update: {
              status: item.homeworkStatus,
              note: item.homeworkNote || null,
              recordedById: auth.user.id,
            },
            create: {
              sessionId,
              studentId: item.studentId,
              status: item.homeworkStatus,
              note: item.homeworkNote || null,
              recordedById: auth.user.id,
            },
          })
        );
      }
    }

    ops.push(
      prisma.classSession.update({
        where: { id: sessionId },
        data: {
          status: session.status === "MAKEUP" ? "MAKEUP" : "COMPLETED",
          topic: body.topic !== undefined ? body.topic : session.topic,
        },
      })
    );

    await prisma.$transaction(ops);
    return NextResponse.json({ ok: true, savedCount: items.length });
  } catch (err) {
    console.error("Save attendance error:", err);
    return NextResponse.json({ error: "Không thể lưu điểm danh" }, { status: 400 });
  }
}
