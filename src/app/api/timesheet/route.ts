import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildClassAccessWhere, canAccessClass } from "@/lib/scope";
import { getVnDayOfWeek } from "@/lib/class-parser";
import type { AttendanceStatus } from "@prisma/client";

function normalizeDateNoon(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

async function getAbsenceThresholds() {
  const settings = await prisma.systemSetting.findMany({
    where: { key: { in: ["TA_MAX_OVERALL_ABSENCE_PCT", "TA_MAX_CLASS_ABSENCE_PCT"] } },
  });
  const map = new Map(settings.map((s) => [s.key, Number(s.value)]));
  return {
    maxOverallPct: map.get("TA_MAX_OVERALL_ABSENCE_PCT") ?? 10,
    maxClassPct: map.get("TA_MAX_CLASS_ABSENCE_PCT") ?? 15,
  };
}

export async function GET(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { user } = auth;
  const { searchParams } = new URL(req.url);
  const dateStr = searchParams.get("date") || new Date().toISOString().slice(0, 10);
  const monthKey = searchParams.get("month") || getMonthKey(dateStr);
  const campusId = searchParams.get("campusId") || "";
  const onlyScheduledDay = searchParams.get("onlyScheduled") !== "false";

  const targetDate = normalizeDateNoon(dateStr);
  const dayStart = new Date(targetDate);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(targetDate);
  dayEnd.setHours(23, 59, 59, 999);
  const vnDay = getVnDayOfWeek(targetDate);

  const accessWhere = await buildClassAccessWhere(user.id, user.role);

  const [lockRec, thresholds, classes, dayEntries, monthEntries] = await Promise.all([
    prisma.timesheetLock.findUnique({ where: { monthKey } }),
    getAbsenceThresholds(),
    prisma.class.findMany({
      where: {
        AND: [
          accessWhere,
          { isActive: true },
          campusId ? { campusId } : {},
          onlyScheduledDay ? { scheduleDays: { has: vnDay } } : {},
        ],
      },
      include: {
        campus: { select: { id: true, name: true, code: true } },
        subject: { select: { name: true, code: true } },
        teachers: { include: { teacher: { select: { id: true, fullName: true } } } },
        tas: { include: { ta: { select: { id: true, fullName: true, email: true, phone: true } } } },
        substitutes: {
          where: {
            isActive: true,
            startDate: { lte: dayEnd },
            endDate: { gte: dayStart },
          },
          include: {
            substituteTa: { select: { id: true, fullName: true, email: true, phone: true } },
          },
        },
        _count: { select: { students: { where: { status: "ACTIVE" } } } },
      },
      orderBy: [{ startTime: "asc" }, { classCode: "asc" }],
      take: 120,
    }),
    prisma.workTimesheet.findMany({
      where: {
        workDate: { gte: dayStart, lte: dayEnd },
        ...(user.role === "TA" ? { userId: user.id } : {}),
      },
      include: {
        lockedBy: { select: { fullName: true } },
      },
    }),
    prisma.workTimesheet.findMany({
      where: {
        monthKey,
        personType: "TA",
        ...(user.role === "TA" ? { userId: user.id } : { class: accessWhere }),
      },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true } },
        class: { select: { id: true, classCode: true, campus: { select: { name: true } } } },
      },
    }),
  ]);

  // Tính báo cáo chuyên cần & % vắng của từng Trợ giảng (cả tổng & theo từng lớp)
  const taOverallMap = new Map<
    string,
    {
      ta: { id: string; fullName: string; email: string; phone: string | null };
      totalShifts: number;
      present: number;
      late: number;
      absentExcused: number;
      absentUnexcused: number;
      perClass: Map<
        string,
        { classCode: string; campusName: string; total: number; absent: number; late: number }
      >;
    }
  >();

  for (const e of monthEntries) {
    if (!e.userId || !e.user) continue;
    let bucket = taOverallMap.get(e.userId);
    if (!bucket) {
      bucket = {
        ta: e.user,
        totalShifts: 0,
        present: 0,
        late: 0,
        absentExcused: 0,
        absentUnexcused: 0,
        perClass: new Map(),
      };
      taOverallMap.set(e.userId, bucket);
    }
    bucket.totalShifts++;
    const isAbsent = e.status === "ABSENT_EXCUSED" || e.status === "ABSENT_UNEXCUSED";
    if (e.status === "PRESENT") bucket.present++;
    else if (e.status === "LATE") bucket.late++;
    else if (e.status === "ABSENT_EXCUSED") bucket.absentExcused++;
    else bucket.absentUnexcused++;

    let clsStat = bucket.perClass.get(e.classId);
    if (!clsStat) {
      clsStat = {
        classCode: e.class.classCode,
        campusName: e.class.campus.name,
        total: 0,
        absent: 0,
        late: 0,
      };
      bucket.perClass.set(e.classId, clsStat);
    }
    clsStat.total++;
    if (isAbsent) clsStat.absent++;
    if (e.status === "LATE") clsStat.late++;
  }

  const taReport = Array.from(taOverallMap.values())
    .map((b) => {
      const absentTotal = b.absentExcused + b.absentUnexcused;
      const overallAbsencePct =
        b.totalShifts > 0 ? Number(((absentTotal / b.totalShifts) * 100).toFixed(1)) : 0;
      const classesBreakdown = Array.from(b.perClass.values()).map((c) => {
        const absencePct = c.total > 0 ? Number(((c.absent / c.total) * 100).toFixed(1)) : 0;
        return {
          ...c,
          absencePct,
          exceedsClassThreshold: absencePct > thresholds.maxClassPct,
        };
      });
      return {
        ta: b.ta,
        totalShifts: b.totalShifts,
        present: b.present,
        late: b.late,
        absentExcused: b.absentExcused,
        absentUnexcused: b.absentUnexcused,
        absentTotal,
        overallAbsencePct,
        exceedsOverallThreshold: overallAbsencePct > thresholds.maxOverallPct,
        classesBreakdown,
      };
    })
    .sort((a, b) => b.overallAbsencePct - a.overallAbsencePct);

  return NextResponse.json({
    date: dateStr,
    monthKey,
    vnDay,
    isLocked: Boolean(lockRec?.isLocked),
    thresholds,
    classes,
    dayEntries,
    taReport,
  });
}

export async function POST(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { user } = auth;

  try {
    const body = await req.json();
    const dateStr = String(body.date || new Date().toISOString().slice(0, 10));
    const monthKey = getMonthKey(dateStr);
    const workDate = normalizeDateNoon(dateStr);

    // Kiểm tra khóa bảng công tháng (áp dụng khóa sửa đối với Trợ giảng)
    if (user.role === "TA") {
      const lock = await prisma.timesheetLock.findUnique({ where: { monthKey } });
      if (lock?.isLocked) {
        return NextResponse.json(
          { error: `Phòng Giáo vụ đã khóa chấm công tháng ${monthKey}. Không thể chỉnh sửa.` },
          { status: 403 }
        );
      }
    }

    const items: Array<{
      classId: string;
      personType: "TA" | "TEACHER";
      userId?: string | null;
      teacherId?: string | null;
      status: AttendanceStatus;
      substituteName?: string | null;
      isSubstitute?: boolean;
      lockByConsultant?: boolean;
      note?: string | null;
    }> = Array.isArray(body.items) ? body.items : [];

    // Lấy sĩ số đang theo học (ACTIVE) cho các lớp liên quan để tự động lưu snapshot tính lương
    const uniqueClassIds = Array.from(new Set(items.map((i) => i.classId)));
    const [activeCounts, regularClassTAs, existingEntries] = await Promise.all([
      prisma.classStudent.groupBy({
        by: ["classId"],
        where: { classId: { in: uniqueClassIds }, status: "ACTIVE" },
        _count: { _all: true },
      }),
      prisma.classTA.findMany({
        where: { classId: { in: uniqueClassIds } },
        select: { classId: true, taId: true },
      }),
      prisma.workTimesheet.findMany({
        where: {
          classId: { in: uniqueClassIds },
          workDate,
        },
        select: { classId: true, targetKey: true, isLockedByConsultant: true },
      }),
    ]);

    const activeCountMap = new Map(activeCounts.map((c) => [c.classId, c._count._all]));
    const regularTASet = new Set(regularClassTAs.map((r) => `${r.classId}_${r.taId}`));
    const lockedKeySet = new Set(
      existingEntries
        .filter((e) => e.isLockedByConsultant)
        .map((e) => `${e.classId}_${e.targetKey}`)
    );

    const ops = [];
    const skippedLocked: string[] = [];

    for (const item of items) {
      if (user.role === "TA") {
        // TG chỉ tự chấm công cho chính mình
        if (item.personType !== "TA" || item.userId !== user.id) continue;
      }
      const allowed = await canAccessClass(user.id, user.role, item.classId);
      if (!allowed) continue;

      const targetKey =
        item.personType === "TA"
          ? `TA_${item.userId}`
          : `TEACHER_${item.teacherId || "PRIMARY"}`;

      // Nếu Tư vấn đã khóa buổi chấm công này thì TG không thể tự sửa lại!
      if (user.role === "TA" && lockedKeySet.has(`${item.classId}_${targetKey}`)) {
        skippedLocked.push(item.classId);
        continue;
      }

      const subName = item.substituteName ? String(item.substituteName).trim() : null;
      // Tự động nhận diện ca đi thay: nếu userId KHÔNG phải TG chính của lớp đó -> isSubstitute = true
      const isSubShift =
        item.personType === "TA" && item.userId
          ? Boolean(item.isSubstitute) || !regularTASet.has(`${item.classId}_${item.userId}`)
          : Boolean(subName);

      const snapshotCount = activeCountMap.get(item.classId) ?? 0;
      const canSetLock =
        user.role === "CONSULTANT" || user.role === "ADMIN" || user.role === "ACADEMIC_AFFAIRS";
      const lockPatch =
        canSetLock && item.lockByConsultant !== undefined
          ? {
              isLockedByConsultant: Boolean(item.lockByConsultant),
              lockedById: item.lockByConsultant ? user.id : null,
              lockedAt: item.lockByConsultant ? new Date() : null,
            }
          : {};

      ops.push(
        prisma.workTimesheet.upsert({
          where: {
            classId_workDate_targetKey: {
              classId: item.classId,
              workDate,
              targetKey,
            },
          },
          update: {
            monthKey,
            status: item.status,
            substituteName: subName,
            isSubstitute: isSubShift,
            studentCountSnapshot: snapshotCount,
            note: item.note ? String(item.note).trim() : null,
            recordedById: user.id,
            ...lockPatch,
          },
          create: {
            monthKey,
            workDate,
            classId: item.classId,
            personType: item.personType,
            targetKey,
            userId: item.personType === "TA" ? item.userId || null : null,
            teacherId: item.personType === "TEACHER" ? item.teacherId || null : null,
            status: item.status,
            substituteName: subName,
            isSubstitute: isSubShift,
            studentCountSnapshot: snapshotCount,
            note: item.note ? String(item.note).trim() : null,
            recordedById: user.id,
            ...lockPatch,
          },
        })
      );
    }

    if (user.role === "TA" && ops.length === 0 && skippedLocked.length > 0) {
      return NextResponse.json(
        { error: "Tư vấn đã xác nhận và khóa buổi chấm công này. Bạn không thể tự chỉnh sửa." },
        { status: 403 }
      );
    }

    if (ops.length > 0) {
      await prisma.$transaction(ops);
    }

    // Tự động gửi thông báo về Phòng Giáo vụ & Tư vấn chi nhánh khi TG chấm Vắng hoặc Đi trễ
    const alertItems = items.filter(
      (i) =>
        i.personType === "TA" &&
        (i.status === "LATE" || i.status === "ABSENT_EXCUSED" || i.status === "ABSENT_UNEXCUSED")
    );

    if (alertItems.length > 0) {
      const academicUsers = await prisma.user.findMany({
        where: { role: "ACADEMIC_AFFAIRS", isActive: true },
        select: { id: true },
      });

      for (const ai of alertItems) {
        const cls = await prisma.class.findUnique({
          where: { id: ai.classId },
          select: { classCode: true, campusId: true, campus: { select: { name: true } } },
        });
        if (!cls) continue;

        const consultants = await prisma.user.findMany({
          where: {
            role: "CONSULTANT",
            isActive: true,
            managerScopes: { some: { campusId: cls.campusId } },
          },
          select: { id: true },
        });

        const taUser = ai.userId
          ? await prisma.user.findUnique({ where: { id: ai.userId }, select: { fullName: true } })
          : null;

        const statusLabel =
          ai.status === "LATE"
            ? "ĐI TRỄ"
            : ai.status === "ABSENT_EXCUSED"
            ? "VẮNG CÓ PHÉP"
            : "VẮNG KHÔNG PHÉP";

        const recipientIds = Array.from(
          new Set([...academicUsers.map((u) => u.id), ...consultants.map((u) => u.id)])
        ).filter((rid) => rid !== user.id);

        if (recipientIds.length > 0) {
          await prisma.warning.createMany({
            data: recipientIds.map((rid) => ({
              targetUserId: rid,
              issuedById: user.id,
              classId: ai.classId,
              level: ai.status === "LATE" ? "REMINDER" : "WARNING",
              title: `TG ${statusLabel}: ${taUser?.fullName || "Trợ giảng"} — Lớp ${cls.classCode}`,
              message: `Ngày ${dateStr}, Trợ giảng ${taUser?.fullName || ""} báo ${statusLabel} lớp ${cls.classCode} (${cls.campus.name}).${ai.substituteName ? ` Trực thay: ${ai.substituteName}.` : " Cần Tư vấn theo dõi / hỗ trợ điểm danh HS."}${ai.note ? ` Ghi chú: ${ai.note}` : ""}`,
              emailSent: false,
            })),
          });
        }
      }
    }

    return NextResponse.json({ ok: true, savedCount: ops.length });
  } catch (err) {
    console.error("Save timesheet error:", err);
    return NextResponse.json({ error: "Không thể lưu chấm công" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS", "CONSULTANT"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();

    // Tư vấn / Phòng Giáo vụ / Admin khóa hoặc mở khóa 1 bản ghi chấm công theo ngày
    if (body.action === "toggle_entry_lock") {
      const entryId = String(body.entryId || "").trim();
      const isLockedByConsultant = Boolean(body.isLockedByConsultant);
      if (!entryId) return NextResponse.json({ error: "Thiếu mã bản ghi chấm công" }, { status: 400 });

      const entry = await prisma.workTimesheet.findUnique({ where: { id: entryId } });
      if (!entry) return NextResponse.json({ error: "Không tìm thấy bản ghi chấm công" }, { status: 404 });

      if (!(await canAccessClass(auth.user.id, auth.user.role, entry.classId))) {
        return NextResponse.json({ error: "Không có quyền khóa chấm công lớp này" }, { status: 403 });
      }

      const updated = await prisma.workTimesheet.update({
        where: { id: entryId },
        data: {
          isLockedByConsultant,
          lockedById: isLockedByConsultant ? auth.user.id : null,
          lockedAt: isLockedByConsultant ? new Date() : null,
        },
      });
      return NextResponse.json({ ok: true, entry: updated });
    }

    if (auth.user.role === "CONSULTANT") {
      return NextResponse.json(
        { error: "Chỉ Admin và Phòng Giáo vụ mới có quyền khóa tháng hoặc đổi ngưỡng cảnh báo" },
        { status: 403 }
      );
    }

    if (body.action === "toggle_lock") {
      const monthKey = String(body.monthKey || "").trim();
      const isLocked = Boolean(body.isLocked);
      if (!monthKey) return NextResponse.json({ error: "Thiếu tháng cần khóa" }, { status: 400 });

      const rec = await prisma.timesheetLock.upsert({
        where: { monthKey },
        update: { isLocked, lockedById: auth.user.id, lockedAt: new Date() },
        create: { monthKey, isLocked, lockedById: auth.user.id },
      });
      return NextResponse.json({ ok: true, lock: rec });
    }

    if (body.action === "update_settings") {
      const maxOverallPct = Math.min(100, Math.max(0, Number(body.maxOverallPct ?? 10)));
      const maxClassPct = Math.min(100, Math.max(0, Number(body.maxClassPct ?? 15)));

      await prisma.$transaction([
        prisma.systemSetting.upsert({
          where: { key: "TA_MAX_OVERALL_ABSENCE_PCT" },
          update: { value: String(maxOverallPct) },
          create: { key: "TA_MAX_OVERALL_ABSENCE_PCT", value: String(maxOverallPct) },
        }),
        prisma.systemSetting.upsert({
          where: { key: "TA_MAX_CLASS_ABSENCE_PCT" },
          update: { value: String(maxClassPct) },
          create: { key: "TA_MAX_CLASS_ABSENCE_PCT", value: String(maxClassPct) },
        }),
      ]);
      return NextResponse.json({ ok: true, thresholds: { maxOverallPct, maxClassPct } });
    }

    return NextResponse.json({ error: "Hành động không hợp lệ" }, { status: 400 });
  } catch (err) {
    console.error("Timesheet patch error:", err);
    return NextResponse.json({ error: "Không thể cập nhật cài đặt" }, { status: 400 });
  }
}
