import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildClassAccessWhere } from "@/lib/scope";
import { getVnDayOfWeek, parseDaysOfWeek, parseTimeRange } from "@/lib/class-parser";

export async function GET(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const campusId = searchParams.get("campusId") || "";

  const accessWhere = await buildClassAccessWhere(auth.user.id, auth.user.role);

  const classes = await prisma.class.findMany({
    where: {
      AND: [
        accessWhere,
        { isActive: true },
        campusId ? { campusId } : {},
      ],
    },
    include: {
      campus: { select: { id: true, name: true, code: true } },
      subject: { select: { id: true, name: true, code: true } },
      tas: { include: { ta: { select: { id: true, fullName: true, phone: true } } } },
      _count: { select: { students: { where: { status: "ACTIVE" } } } },
    },
    orderBy: [{ startTime: "asc" }, { classCode: "asc" }],
  });

  // Kiểm tra buổi học hôm nay & lịch nghỉ lễ hôm nay
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);
  const todayVnDay = getVnDayOfWeek(todayStart);

  const [todaySessions, todayHolidays] = await Promise.all([
    prisma.classSession.findMany({
      where: {
        sessionDate: { gte: todayStart, lte: todayEnd },
        classId: { in: classes.map((c) => c.id) },
      },
      include: { _count: { select: { attendances: true } } },
    }),
    prisma.holiday.findMany({
      where: {
        startDate: { lte: todayEnd },
        endDate: { gte: todayStart },
      },
    }),
  ]);

  const sessionByClass = new Map(todaySessions.map((s) => [s.classId, s]));

  // Xây dựng TKB tuần (2..8) và danh sách lớp hôm nay
  const weekly: Record<number, typeof classes> = { 2: [], 3: [], 4: [], 5: [], 6: [], 7: [], 8: [] };
  const todayClasses = [];

  for (const cls of classes) {
    const days = cls.scheduleDays.length > 0 ? cls.scheduleDays : parseDaysOfWeek(cls.daysOfWeek);
    const { startTime, endTime } =
      cls.startTime ? { startTime: cls.startTime, endTime: cls.endTime } : parseTimeRange(cls.timeRange);

    const enriched = {
      ...cls,
      scheduleDays: days,
      startTime,
      endTime,
    };

    for (const d of days) {
      if (weekly[d]) weekly[d].push(enriched);
    }

    if (days.includes(todayVnDay)) {
      const holiday = todayHolidays.find((h) => !h.campusId || h.campusId === cls.campusId);
      const sess = sessionByClass.get(cls.id);
      todayClasses.push({
        ...enriched,
        isHoliday: Boolean(holiday),
        holidayTitle: holiday?.title || null,
        todaySession: sess
          ? { id: sess.id, status: sess.status, attendanceCount: sess._count.attendances }
          : null,
      });
    }
  }

  return NextResponse.json({
    todayVnDay,
    todayDate: todayStart.toISOString(),
    todayClasses,
    weekly,
  });
}

/**
 * Tạo nhanh (hoặc lấy lại) buổi học hôm nay của 1 lớp để TG bấm 1 chạm vào điểm danh ngay
 */
export async function POST(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { classId } = await req.json();
    const cls = await prisma.class.findUnique({ where: { id: classId } });
    if (!cls) return NextResponse.json({ error: "Không tìm thấy lớp" }, { status: 404 });

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    let session = await prisma.classSession.findFirst({
      where: {
        classId,
        sessionDate: { gte: todayStart, lte: todayEnd },
      },
    });

    if (!session) {
      session = await prisma.classSession.create({
        data: {
          classId,
          sessionDate: new Date(),
          timeRange: cls.timeRange,
          taId: auth.user.role === "TA" ? auth.user.id : null,
          status: "SCHEDULED",
        },
      });
    }

    return NextResponse.json({ sessionId: session.id, classId });
  } catch (err) {
    console.error("Quick session error:", err);
    return NextResponse.json({ error: "Không thể mở buổi điểm danh hôm nay" }, { status: 400 });
  }
}
