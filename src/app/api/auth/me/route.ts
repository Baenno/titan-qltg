import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  // Đọc song song toàn bộ dữ liệu cần thiết (không chạy UPDATE ghi DB trên mỗi request đọc)
  const now = new Date();
  const currentMonthKey = now.toISOString().slice(0, 7);

  const [unreadWarnings, overdueTasks, unreadAnnouncements, myMonthShifts, settings] =
    await Promise.all([
      prisma.warning.findMany({
        where: { targetUserId: user.id, isRead: false },
        include: {
          issuedBy: { select: { fullName: true, role: true } },
          class: { select: { classCode: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.task.findMany({
        where: {
          assigneeId: user.id,
          OR: [
            { status: "OVERDUE" },
            { status: { in: ["PENDING", "IN_PROGRESS"] }, dueAt: { lt: now } },
          ],
        },
        include: { class: { select: { classCode: true } } },
        orderBy: { dueAt: "asc" },
        take: 10,
      }),
      prisma.announcement.findMany({
        where: {
          isActive: true,
          reads: { none: { userId: user.id } },
        },
        include: {
          createdBy: { select: { fullName: true, role: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      user.role === "TA"
        ? prisma.workTimesheet.findMany({
            where: { userId: user.id, monthKey: currentMonthKey, personType: "TA" },
            include: { class: { select: { classCode: true } } },
          })
        : Promise.resolve([]),
      user.role === "TA"
        ? prisma.systemSetting.findMany({
            where: { key: { in: ["TA_MAX_OVERALL_ABSENCE_PCT", "TA_MAX_CLASS_ABSENCE_PCT"] } },
          })
        : Promise.resolve([]),
    ]);

  // Tính cảnh báo vượt ngưỡng % vắng cho Trợ giảng khi đăng nhập
  const absenceAlerts: Array<{
    scope: string;
    absencePct: number;
    thresholdPct: number;
    absentCount: number;
    totalCount: number;
  }> = [];

  if (user.role === "TA" && myMonthShifts.length > 0) {
    const sMap = new Map(settings.map((s) => [s.key, Number(s.value)]));
    const maxOverall = sMap.get("TA_MAX_OVERALL_ABSENCE_PCT") ?? 10;
    const maxClass = sMap.get("TA_MAX_CLASS_ABSENCE_PCT") ?? 15;

    const totalAll = myMonthShifts.length;
    const absentAll = myMonthShifts.filter(
      (s) => s.status === "ABSENT_EXCUSED" || s.status === "ABSENT_UNEXCUSED"
    ).length;
    const overallPct = Number(((absentAll / totalAll) * 100).toFixed(1));
    if (overallPct > maxOverall) {
      absenceAlerts.push({
        scope: `Tổng tất cả các lớp (tháng ${currentMonthKey})`,
        absencePct: overallPct,
        thresholdPct: maxOverall,
        absentCount: absentAll,
        totalCount: totalAll,
      });
    }

    const byClass = new Map<string, { code: string; total: number; absent: number }>();
    for (const s of myMonthShifts) {
      const cur = byClass.get(s.classId) || { code: s.class.classCode, total: 0, absent: 0 };
      cur.total++;
      if (s.status === "ABSENT_EXCUSED" || s.status === "ABSENT_UNEXCUSED") cur.absent++;
      byClass.set(s.classId, cur);
    }
    for (const c of byClass.values()) {
      const pct = Number(((c.absent / c.total) * 100).toFixed(1));
      if (pct > maxClass) {
        absenceAlerts.push({
          scope: `Lớp ${c.code} (tháng ${currentMonthKey})`,
          absencePct: pct,
          thresholdPct: maxClass,
          absentCount: c.absent,
          totalCount: c.total,
        });
      }
    }
  }

  return NextResponse.json({
    user,
    unreadWarnings,
    overdueTasks,
    unreadAnnouncements,
    absenceAlerts,
  });
}
