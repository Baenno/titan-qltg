import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessClass } from "@/lib/scope";

function parseDateBoundary(dateStr: string, endOfDay = false): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return endOfDay
    ? new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999)
    : new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

/**
 * GET /api/substitutes?classId=...
 * Danh sách phân công TG đi thay tạm thời (còn hiệu lực hoặc toàn bộ theo lớp).
 */
export async function GET(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { searchParams } = new URL(req.url);
  const classId = searchParams.get("classId") || "";

  if (classId && !(await canAccessClass(auth.user.id, auth.user.role, classId))) {
    return NextResponse.json({ error: "Không có quyền xem lớp này" }, { status: 403 });
  }

  const substitutes = await prisma.substituteAssignment.findMany({
    where: {
      isActive: true,
      ...(classId ? { classId } : {}),
      ...(auth.user.role === "TA" ? { substituteTaId: auth.user.id } : {}),
    },
    include: {
      class: { select: { id: true, classCode: true, campus: { select: { name: true } } } },
      substituteTa: { select: { id: true, fullName: true, email: true, phone: true } },
      replacedTa: { select: { id: true, fullName: true } },
      assignedBy: { select: { id: true, fullName: true, role: true } },
    },
    orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    take: 200,
  });

  return NextResponse.json({ substitutes });
}

/**
 * POST /api/substitutes
 * Admin / Phòng Giáo vụ / Tổ Quản lý / Tư vấn thêm TG đi thay tạm thời vào 1 lớp theo khoảng ngày / số buổi.
 */
export async function POST(req: Request) {
  const auth = await requireRole([
    "ADMIN",
    "ACADEMIC_AFFAIRS",
    "MANAGEMENT_TEAM",
    "CONSULTANT",
  ]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const classId = String(body.classId || "").trim();
    const substituteTaId = String(body.substituteTaId || "").trim();
    const replacedTaId = body.replacedTaId ? String(body.replacedTaId).trim() : null;
    const startDateStr = String(body.startDate || new Date().toISOString().slice(0, 10));
    const sessionCount = Math.max(1, Math.min(30, Number(body.sessionCount || 1)));
    const note = body.note ? String(body.note).trim() : null;

    if (!classId || !substituteTaId) {
      return NextResponse.json(
        { error: "Vui lòng chọn lớp và Trợ giảng đi thay" },
        { status: 400 }
      );
    }

    if (!(await canAccessClass(auth.user.id, auth.user.role, classId))) {
      return NextResponse.json(
        { error: "Không có quyền phân công cho lớp này" },
        { status: 403 }
      );
    }

    const [cls, taUser] = await Promise.all([
      prisma.class.findUnique({
        where: { id: classId },
        select: {
          id: true,
          classCode: true,
          scheduleDays: true,
          startTime: true,
          endTime: true,
          campus: { select: { name: true } },
        },
      }),
      prisma.user.findUnique({
        where: { id: substituteTaId },
        select: { id: true, fullName: true, role: true },
      }),
    ]);

    if (!cls) return NextResponse.json({ error: "Không tìm thấy lớp" }, { status: 404 });
    if (!taUser || taUser.role !== "TA") {
      return NextResponse.json({ error: "Người được chọn không phải Trợ giảng" }, { status: 400 });
    }

    const startDate = parseDateBoundary(startDateStr, false);
    // Nếu người dùng truyền endDate thì dùng, nếu không tự tính từ startDate + số buổi theo lịch học của lớp
    let endDate: Date;
    if (body.endDate) {
      endDate = parseDateBoundary(String(body.endDate), true);
    } else {
      const sessionsPerWeek = Math.max(1, cls.scheduleDays.length || 2);
      const weeksNeeded = Math.ceil(sessionCount / sessionsPerWeek);
      const calcEnd = new Date(startDate);
      calcEnd.setDate(calcEnd.getDate() + Math.max(0, weeksNeeded * 7 - 1));
      calcEnd.setHours(23, 59, 59, 999);
      endDate = calcEnd;
    }

    const created = await prisma.substituteAssignment.create({
      data: {
        classId,
        substituteTaId,
        replacedTaId: replacedTaId || null,
        startDate,
        endDate,
        sessionCount,
        note,
        assignedById: auth.user.id,
        isActive: true,
      },
      include: {
        substituteTa: { select: { id: true, fullName: true, email: true, phone: true } },
        replacedTa: { select: { id: true, fullName: true } },
        assignedBy: { select: { id: true, fullName: true, role: true } },
      },
    });

    // Gửi thông báo cho TG đi thay biết lịch trực thay mới
    await prisma.warning.create({
      data: {
        targetUserId: substituteTaId,
        issuedById: auth.user.id,
        classId,
        level: "REMINDER",
        title: `Phân công đi thay lớp ${cls.classCode} (${sessionCount} buổi)`,
        message: `Bạn được ${auth.user.fullName} phân công đi thay lớp ${cls.classCode} (${cls.campus.name}) từ ${startDate.toLocaleDateString("vi-VN")} đến ${endDate.toLocaleDateString("vi-VN")} (${sessionCount} buổi). Vui lòng vào lớp điểm danh, chấm BTVN và chấm công đầy đủ.${note ? ` Ghi chú: ${note}` : ""}`,
        emailSent: false,
      },
    });

    return NextResponse.json({ ok: true, substitute: created });
  } catch (err) {
    console.error("Create substitute error:", err);
    return NextResponse.json({ error: "Không thể thêm TG đi thay" }, { status: 400 });
  }
}

/**
 * DELETE /api/substitutes?id=...
 * Hủy phân công TG đi thay.
 */
export async function DELETE(req: Request) {
  const auth = await requireRole([
    "ADMIN",
    "ACADEMIC_AFFAIRS",
    "MANAGEMENT_TEAM",
    "CONSULTANT",
  ]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id") || "";
  if (!id) return NextResponse.json({ error: "Thiếu mã phân công" }, { status: 400 });

  const existing = await prisma.substituteAssignment.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Không tìm thấy phân công" }, { status: 404 });

  if (!(await canAccessClass(auth.user.id, auth.user.role, existing.classId))) {
    return NextResponse.json({ error: "Không có quyền hủy phân công lớp này" }, { status: 403 });
  }

  await prisma.substituteAssignment.update({
    where: { id },
    data: { isActive: false },
  });

  return NextResponse.json({ ok: true });
}
