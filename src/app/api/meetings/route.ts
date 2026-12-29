import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isManagerOrAbove } from "@/lib/scope";
import type { AttendanceStatus } from "@prisma/client";

function generatePin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export async function GET(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") || "list";

  const [meetings, campuses] = await Promise.all([
    prisma.meeting.findMany({
      include: {
        campus: { select: { id: true, name: true, code: true } },
        createdBy: { select: { fullName: true } },
        attendances: {
          include: {
            user: { select: { id: true, fullName: true, email: true, phone: true } },
            campus: { select: { id: true, name: true, code: true } },
          },
        },
      },
      orderBy: { meetingDate: "desc" },
      take: 40,
    }),
    prisma.campus.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);

  const isManager = isManagerOrAbove(auth.user.role);

  // Ẩn PIN đối với Trợ giảng để bắt buộc nhận PIN tại phòng họp
  const safeMeetings = meetings.map((m) => ({
    ...m,
    pinCode: isManager ? m.pinCode : undefined,
    myAttendance: m.attendances.find((a) => a.userId === auth.user!.id) || null,
  }));

  if (mode === "report" && isManager) {
    const tas = await prisma.user.findMany({
      where: { role: "TA", isActive: true },
      select: { id: true, fullName: true, email: true, phone: true },
      orderBy: { fullName: "asc" },
    });

    const pastMeetings = meetings.filter((m) => new Date(m.meetingDate) <= new Date());
    const totalPast = pastMeetings.length;

    const report = tas.map((ta) => {
      let present = 0;
      let late = 0;
      let absentExcused = 0;
      let absentUnexcused = 0;
      const history: Array<{
        meetingId: string;
        title: string;
        date: string;
        status: string;
        campusName: string;
        lateMinutes: number | null;
      }> = [];

      for (const m of pastMeetings) {
        const rec = m.attendances.find((a) => a.userId === ta.id);
        const st = rec?.status || "ABSENT_UNEXCUSED";
        if (st === "PRESENT") present++;
        else if (st === "LATE") late++;
        else if (st === "ABSENT_EXCUSED") absentExcused++;
        else absentUnexcused++;

        history.push({
          meetingId: m.id,
          title: m.title,
          date: m.meetingDate.toISOString(),
          status: st,
          campusName: rec?.campus?.name || m.campus?.name || "-",
          lateMinutes: rec?.lateMinutes ?? null,
        });
      }

      const attended = present + late;
      const rate = totalPast > 0 ? Math.round((attended / totalPast) * 100) : 100;

      return {
        ta,
        totalMeetings: totalPast,
        present,
        late,
        absentExcused,
        absentUnexcused,
        rate,
        history,
      };
    });

    return NextResponse.json({ meetings: safeMeetings, campuses, tas, report });
  }

  const tas = isManager
    ? await prisma.user.findMany({
        where: { role: "TA", isActive: true },
        select: { id: true, fullName: true, email: true, phone: true },
        orderBy: { fullName: "asc" },
      })
    : [];

  return NextResponse.json({ meetings: safeMeetings, campuses, tas });
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const title = String(body.title || "").trim();
    const meetingDate = body.meetingDate ? new Date(body.meetingDate) : null;
    const startTime = String(body.startTime || "09:00").trim();
    const endTime = String(body.endTime || "10:30").trim();
    const campusId = body.campusId ? String(body.campusId) : null;
    const isRecurring = Boolean(body.isRecurring);
    const recurrenceWeeks = Math.max(1, Number(body.recurrenceWeeks || 2));
    const occurrences = isRecurring ? Math.min(12, Math.max(1, Number(body.occurrences || 6))) : 1;

    if (!title || !meetingDate) {
      return NextResponse.json({ error: "Vui lòng nhập tiêu đề và ngày họp" }, { status: 400 });
    }

    const created = [];
    for (let i = 0; i < occurrences; i++) {
      const dt = new Date(meetingDate.getTime() + i * recurrenceWeeks * 7 * 24 * 60 * 60 * 1000);
      const itemTitle = occurrences > 1 ? `${title} (Kỳ ${i + 1})` : title;
      const m = await prisma.meeting.create({
        data: {
          title: itemTitle,
          meetingDate: dt,
          startTime,
          endTime,
          campusId,
          pinCode: generatePin(),
          isRecurring,
          recurrenceWeeks,
          notes: body.notes ? String(body.notes).trim() : null,
          createdById: auth.user.id,
        },
      });
      created.push(m);
    }

    return NextResponse.json({ meetings: created, count: created.length });
  } catch (err) {
    console.error("Create meeting error:", err);
    return NextResponse.json({ error: "Không thể tạo lịch họp" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const { action, meetingId } = body;
    if (!meetingId) {
      return NextResponse.json({ error: "Thiếu mã kỳ họp" }, { status: 400 });
    }

    const meeting = await prisma.meeting.findUnique({ where: { id: meetingId } });
    if (!meeting) {
      return NextResponse.json({ error: "Không tìm thấy kỳ họp" }, { status: 404 });
    }

    // 1. Trợ giảng tự điểm danh tại bất kỳ cơ sở nào bằng mã PIN 4 số
    if (action === "self_checkin") {
      const pinCode = String(body.pinCode || "").trim();
      const campusId = String(body.campusId || "").trim();

      if (!campusId) {
        return NextResponse.json({ error: "Vui lòng chọn cơ sở bạn đang tham gia họp" }, { status: 400 });
      }
      if (pinCode !== meeting.pinCode) {
        return NextResponse.json({ error: "Mã PIN điểm danh không đúng. Vui lòng hỏi Tổ Quản lý tại phòng họp." }, { status: 400 });
      }

      // Tính tự động đi trễ so với giờ bắt đầu họp (cho phép châm chước 5 phút)
      const now = new Date();
      const [sh, sm] = meeting.startTime.split(":").map(Number);
      const startDt = new Date(meeting.meetingDate);
      startDt.setHours(sh || 9, sm || 0, 0, 0);

      let status: AttendanceStatus = "PRESENT";
      let lateMinutes: number | null = null;
      const diffMins = Math.floor((now.getTime() - startDt.getTime()) / 60000);
      if (diffMins > 5 && now.toDateString() === startDt.toDateString()) {
        status = "LATE";
        lateMinutes = diffMins;
      }

      const record = await prisma.meetingAttendance.upsert({
        where: { meetingId_userId: { meetingId, userId: auth.user.id } },
        update: {
          campusId,
          status,
          lateMinutes,
          checkedInAt: now,
          checkedInBySelf: true,
          note: body.note || null,
        },
        create: {
          meetingId,
          userId: auth.user.id,
          campusId,
          status,
          lateMinutes,
          checkedInAt: now,
          checkedInBySelf: true,
          note: body.note || null,
        },
      });

      return NextResponse.json({ ok: true, record });
    }

    // 2. Quản lý điểm danh hoặc cập nhật trực tiếp cho từng Trợ giảng
    if (action === "manager_mark") {
      if (!isManagerOrAbove(auth.user.role)) {
        return NextResponse.json({ error: "Không có quyền điểm danh thay" }, { status: 403 });
      }
      const items: Array<{
        userId: string;
        campusId?: string | null;
        status: AttendanceStatus;
        lateMinutes?: number | null;
        note?: string;
      }> = Array.isArray(body.items) ? body.items : [];

      await prisma.$transaction(
        items.map((item) =>
          prisma.meetingAttendance.upsert({
            where: { meetingId_userId: { meetingId, userId: item.userId } },
            update: {
              campusId: item.campusId || null,
              status: item.status,
              lateMinutes: item.status === "LATE" ? Number(item.lateMinutes || 10) : null,
              note: item.note || null,
              recordedById: auth.user!.id,
            },
            create: {
              meetingId,
              userId: item.userId,
              campusId: item.campusId || null,
              status: item.status,
              lateMinutes: item.status === "LATE" ? Number(item.lateMinutes || 10) : null,
              note: item.note || null,
              recordedById: auth.user!.id,
              checkedInAt: item.status === "PRESENT" || item.status === "LATE" ? new Date() : null,
            },
          })
        )
      );

      return NextResponse.json({ ok: true, savedCount: items.length });
    }

    // 3. Admin / Phòng Giáo vụ điều chỉnh (dời) ngày họp sang tuần sau hoặc ngày khác
    if (action === "reschedule") {
      if (auth.user.role !== "ADMIN" && auth.user.role !== "ACADEMIC_AFFAIRS") {
        return NextResponse.json({ error: "Chỉ Admin và Phòng Giáo vụ được điều chỉnh lịch họp" }, { status: 403 });
      }
      const newDate = body.newDate ? new Date(body.newDate) : null;
      const shiftSubsequent = Boolean(body.shiftSubsequent);
      if (!newDate) {
        return NextResponse.json({ error: "Vui lòng chọn ngày họp mới" }, { status: 400 });
      }

      const diffMs = newDate.getTime() - meeting.meetingDate.getTime();
      await prisma.meeting.update({
        where: { id: meetingId },
        data: {
          meetingDate: newDate,
          ...(body.startTime ? { startTime: String(body.startTime) } : {}),
          ...(body.endTime ? { endTime: String(body.endTime) } : {}),
          ...(body.notes !== undefined ? { notes: String(body.notes) } : {}),
        },
      });

      if (shiftSubsequent && diffMs !== 0) {
        const later = await prisma.meeting.findMany({
          where: {
            meetingDate: { gt: meeting.meetingDate },
            isRecurring: true,
          },
        });
        for (const lm of later) {
          await prisma.meeting.update({
            where: { id: lm.id },
            data: { meetingDate: new Date(lm.meetingDate.getTime() + diffMs) },
          });
        }
      }

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Hành động không hợp lệ" }, { status: 400 });
  } catch (err) {
    console.error("Meeting patch error:", err);
    return NextResponse.json({ error: "Lỗi cập nhật điểm danh họp" }, { status: 400 });
  }
}
