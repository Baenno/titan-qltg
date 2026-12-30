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

  const [enrollments, session, allHwSessions] = await Promise.all([
    prisma.classStudent.findMany({
      where: { classId },
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            fullName: true,
            contactName: true,
            contactPhone: true,
            secondaryPhone: true,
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
    // Lấy tất cả buổi có giao số lượng BTVN để tính tổng tích lũy (bỏ qua buổi HS vắng!)
    prisma.classSession.findMany({
      where: { classId, homeworkTotal: { gt: 0 } },
      select: {
        id: true,
        homeworkTotal: true,
        attendances: { select: { studentId: true, status: true } },
        homeworks: { select: { studentId: true, completedCount: true } },
      },
    }),
  ]);

  // Tính tổng số bài đã làm / tổng số bài được giao (bỏ qua buổi HS vắng)
  const cumMap = new Map<string, { done: number; total: number }>();
  for (const s of allHwSessions) {
    const hwTotal = s.homeworkTotal || 0;
    if (hwTotal <= 0) continue;
    const attBySt = new Map(s.attendances.map((a) => [a.studentId, a.status]));
    const hwBySt = new Map(s.homeworks.map((h) => [h.studentId, h.completedCount]));

    for (const en of enrollments) {
      const sid = en.studentId;
      const attSt = attBySt.get(sid);
      // Nếu học sinh vắng buổi này -> BỎ QUA không cộng vào tổng bài được giao
      if (attSt === "ABSENT_EXCUSED" || attSt === "ABSENT_UNEXCUSED") continue;
      if (!attSt && !hwBySt.has(sid)) continue;

      const cur = cumMap.get(sid) || { done: 0, total: 0 };
      cur.total += hwTotal;
      cur.done += Math.max(0, hwBySt.get(sid) ?? 0);
      cumMap.set(sid, cur);
    }
  }

  const attMap = new Map((session?.attendances || []).map((a) => [a.studentId, a]));
  const hwMap = new Map((session?.homeworks || []).map((h) => [h.studentId, h]));

  const rows = enrollments.map((e) => {
    const att = attMap.get(e.studentId);
    const hw = hwMap.get(e.studentId);
    const cum = cumMap.get(e.studentId) || { done: 0, total: 0 };
    return {
      studentId: e.studentId,
      studentCode: e.student.studentCode,
      fullName: e.student.fullName,
      contactName: e.student.contactName,
      contactPhone: e.student.contactPhone,
      secondaryPhone: e.student.secondaryPhone,
      enrollmentStatus: e.status,
      attendanceStatus: (att?.status || "PRESENT") as AttendanceStatus,
      lateMinutes: att?.lateMinutes ?? null,
      attendanceNote: att?.note || "",
      contactedParent: att?.contactedParent || "",
      contactReason: att?.contactReason || "",
      homeworkStatus: (hw?.status || "COMPLETED") as HomeworkStatus,
      completedCount: hw?.completedCount ?? null,
      homeworkNote: hw?.note || "",
      cumHomeworkDone: cum.done,
      cumHomeworkTotal: cum.total,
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
          homeworkTotal: session.homeworkTotal ?? null,
          note: session.note || "",
          updatedAt: session.updatedAt,
        }
      : null,
    rows,
  });
}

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
    const homeworkTotal =
      body.homeworkTotal !== undefined && body.homeworkTotal !== null && body.homeworkTotal !== ""
        ? Math.max(0, Number(body.homeworkTotal))
        : null;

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
          homeworkTotal,
        },
      });
    } else {
      session = await prisma.classSession.update({
        where: { id: session.id },
        data: {
          status: session.status === "MAKEUP" ? "MAKEUP" : "COMPLETED",
          topic: body.topic !== undefined ? body.topic : session.topic,
          homeworkTotal,
        },
      });
    }

    const items: Array<{
      studentId: string;
      attendanceStatus: AttendanceStatus;
      lateMinutes?: number | null;
      attendanceNote?: string;
      contactedParent?: string;
      contactReason?: string;
      homeworkStatus?: HomeworkStatus;
      completedCount?: number | string | null;
      homeworkNote?: string;
    }> = Array.isArray(body.items) ? body.items : [];

    const ops = [];
    for (const item of items) {
      const isAbsent =
        item.attendanceStatus === "ABSENT_EXCUSED" ||
        item.attendanceStatus === "ABSENT_UNEXCUSED";

      ops.push(
        prisma.attendance.upsert({
          where: { sessionId_studentId: { sessionId: session.id, studentId: item.studentId } },
          update: {
            status: item.attendanceStatus,
            lateMinutes: item.attendanceStatus === "LATE" ? Number(item.lateMinutes || 5) : null,
            note: item.attendanceNote || null,
            contactedParent: item.contactedParent || null,
            contactReason: item.contactReason || null,
            recordedById: auth.user.id,
          },
          create: {
            sessionId: session.id,
            studentId: item.studentId,
            status: item.attendanceStatus,
            lateMinutes: item.attendanceStatus === "LATE" ? Number(item.lateMinutes || 5) : null,
            note: item.attendanceNote || null,
            contactedParent: item.contactedParent || null,
            contactReason: item.contactReason || null,
            recordedById: auth.user.id,
          },
        })
      );

      // Tính tự động trạng thái BTVN từ số bài đã làm (nếu buổi này có nhập Tổng số bài tập)
      const compCount =
        !isAbsent &&
        item.completedCount !== undefined &&
        item.completedCount !== null &&
        item.completedCount !== ""
          ? Math.max(0, Number(item.completedCount))
          : null;

      let hwStatus: HomeworkStatus = item.homeworkStatus || "COMPLETED";
      if (!isAbsent && homeworkTotal && homeworkTotal > 0 && compCount !== null) {
        if (compCount === 0) hwStatus = "NOT_DONE";
        else if (compCount >= homeworkTotal) hwStatus = "COMPLETED";
        else hwStatus = "INCOMPLETE";
      }

      ops.push(
        prisma.homeworkRecord.upsert({
          where: { sessionId_studentId: { sessionId: session.id, studentId: item.studentId } },
          update: {
            status: hwStatus,
            completedCount: compCount,
            note: item.homeworkNote || null,
            recordedById: auth.user.id,
          },
          create: {
            sessionId: session.id,
            studentId: item.studentId,
            status: hwStatus,
            completedCount: compCount,
            note: item.homeworkNote || null,
            recordedById: auth.user.id,
          },
        })
      );
    }

    await prisma.$transaction(ops);
    return NextResponse.json({ ok: true, sessionId: session.id, savedCount: items.length });
  } catch (err) {
    console.error("Save attendance by date error:", err);
    return NextResponse.json({ error: "Không thể lưu điểm danh" }, { status: 400 });
  }
}
