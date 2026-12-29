import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessClass } from "@/lib/scope";
import type { AttendanceStatus, HomeworkStatus } from "@prisma/client";

function getDayBounds(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const start = new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
  const end = new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999);
  const noon = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
  return { start, end, noon };
}

/**
 * Lấy danh sách toàn bộ học sinh đang học của lớp kèm dữ liệu điểm danh/BTVN của 1 ngày cụ thể.
 * Dù ngày đó chưa có buổi học trong DB, vẫn trả sẵn danh sách HS để TG tích chọn ngay 1 chạm!
 * Nếu đã điểm danh trước đó, trả dữ liệu đã lưu để TG cập nhật / sửa lại (VD: Vắng -> Đi trễ).
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { id: classId } = await context.params;
  if (!(await canAccessClass(auth.user.id, auth.user.role, classId))) {
    return NextResponse.json({ error: "Không có quyền truy cập lớp này" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const dateStr = searchParams.get("date") || new Date().toISOString().slice(0, 10);
  const { start, end } = getDayBounds(dateStr);

  const [enrollments, session] = await Promise.all([
    prisma.classStudent.findMany({
      where: { classId },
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
    prisma.classSession.findFirst({
      where: { classId, sessionDate: { gte: start, lte: end } },
      include: {
        attendances: true,
        homeworks: true,
      },
    }),
  ]);

  const attMap = new Map((session?.attendances || []).map((a) => [a.studentId, a]));
  const hwMap = new Map((session?.homeworks || []).map((h) => [h.studentId, h]));

  const rows = enrollments.map((e) => {
    const att = attMap.get(e.studentId);
    const hw = hwMap.get(e.studentId);
    return {
      studentId: e.studentId,
      studentCode: e.student.studentCode,
      fullName: e.student.fullName,
      contactPhone: e.student.contactPhone,
      enrollmentStatus: e.status,
      attendanceStatus: (att?.status || "PRESENT") as AttendanceStatus,
      lateMinutes: att?.lateMinutes ?? null,
      attendanceNote: att?.note || "",
      homeworkStatus: (hw?.status || "COMPLETED") as HomeworkStatus,
      homeworkNote: hw?.note || "",
      hasRecord: Boolean(att),
    };
  });

  return NextResponse.json({
    date: dateStr,
    session: session
      ? {
          id: session.id,
          status: session.status,
          topic: session.topic || "",
          note: session.note || "",
          updatedAt: session.updatedAt,
        }
      : null,
    rows,
  });
}

/**
 * Lưu hoặc cập nhật điểm danh + đi trễ + BTVN trực tiếp theo ngày (tự tạo ClassSession nếu chưa có).
 * Hỗ trợ chỉnh sửa lại thoải mái nhiều lần (VD: lỡ tích Vắng -> đổi sang Đi trễ).
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { id: classId } = await context.params;
  if (!(await canAccessClass(auth.user.id, auth.user.role, classId))) {
    return NextResponse.json({ error: "Không có quyền lưu điểm danh lớp này" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const dateStr = String(body.date || new Date().toISOString().slice(0, 10));
    const { start, end, noon } = getDayBounds(dateStr);

    const cls = await prisma.class.findUnique({ where: { id: classId } });
    if (!cls) return NextResponse.json({ error: "Không tìm thấy lớp" }, { status: 404 });

    let session = await prisma.classSession.findFirst({
      where: { classId, sessionDate: { gte: start, lte: end } },
    });

    if (!session) {
      session = await prisma.classSession.create({
        data: {
          classId,
          sessionDate: noon,
          timeRange: cls.timeRange,
          taId: auth.user.role === "TA" ? auth.user.id : null,
          status: "COMPLETED",
          topic: body.topic || null,
        },
      });
    } else {
      session = await prisma.classSession.update({
        where: { id: session.id },
        data: {
          status: session.status === "MAKEUP" ? "MAKEUP" : "COMPLETED",
          topic: body.topic !== undefined ? body.topic : session.topic,
        },
      });
    }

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
          where: { sessionId_studentId: { sessionId: session.id, studentId: item.studentId } },
          update: {
            status: item.attendanceStatus,
            lateMinutes: item.attendanceStatus === "LATE" ? Number(item.lateMinutes || 5) : null,
            note: item.attendanceNote || null,
            recordedById: auth.user.id,
          },
          create: {
            sessionId: session.id,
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
            where: { sessionId_studentId: { sessionId: session.id, studentId: item.studentId } },
            update: {
              status: item.homeworkStatus,
              note: item.homeworkNote || null,
              recordedById: auth.user.id,
            },
            create: {
              sessionId: session.id,
              studentId: item.studentId,
              status: item.homeworkStatus,
              note: item.homeworkNote || null,
              recordedById: auth.user.id,
            },
          })
        );
      }
    }

    await prisma.$transaction(ops);
    return NextResponse.json({ ok: true, sessionId: session.id, savedCount: items.length });
  } catch (err) {
    console.error("Save attendance by date error:", err);
    return NextResponse.json({ error: "Không thể lưu điểm danh" }, { status: 400 });
  }
}
