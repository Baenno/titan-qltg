import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isManagerOrAbove } from "@/lib/scope";
import { sendSystemEmail } from "@/lib/email";
import type { TaskPriority, TaskStatus, WarningLevel } from "@prisma/client";

export async function GET(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  // Tự động chuyển các task quá hạn sang OVERDUE
  await prisma.task.updateMany({
    where: {
      status: { in: ["PENDING", "IN_PROGRESS"] },
      dueAt: { lt: new Date() },
    },
    data: { status: "OVERDUE" },
  });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") as TaskStatus | null;
  const assigneeId = searchParams.get("assigneeId") || "";

  const where = {
    ...(auth.user.role === "TA" ? { assigneeId: auth.user.id } : assigneeId ? { assigneeId } : {}),
    ...(status ? { status } : {}),
  };

  const tasks = await prisma.task.findMany({
    where,
    include: {
      assignee: { select: { id: true, fullName: true, email: true, phone: true, role: true } },
      creator: { select: { id: true, fullName: true, role: true } },
      class: { select: { id: true, classCode: true, campus: { select: { name: true } } } },
    },
    orderBy: [{ status: "desc" }, { dueAt: "asc" }],
    take: 100,
  });

  return NextResponse.json({ tasks });
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS", "MANAGEMENT_TEAM"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const title = String(body.title || "").trim();
    const assigneeId = String(body.assigneeId || "");
    const dueAt = body.dueAt ? new Date(body.dueAt) : null;

    if (!title || !assigneeId || !dueAt) {
      return NextResponse.json({ error: "Vui lòng nhập tiêu đề, người nhận và hạn chót" }, { status: 400 });
    }

    const assignee = await prisma.user.findUnique({ where: { id: assigneeId } });
    if (!assignee) {
      return NextResponse.json({ error: "Không tìm thấy nhân sự được giao việc" }, { status: 404 });
    }

    const task = await prisma.task.create({
      data: {
        title,
        description: body.description ? String(body.description).trim() : null,
        classId: body.classId || null,
        assigneeId,
        creatorId: auth.user.id,
        dueAt,
        priority: (body.priority as TaskPriority) || "MEDIUM",
        status: dueAt < new Date() ? "OVERDUE" : "PENDING",
      },
      include: {
        class: { select: { classCode: true } },
      },
    });

    // Gửi email thông báo giao việc mới
    await sendSystemEmail({
      to: assignee.email,
      subject: `[TITAN EDUCATION] Nhiệm vụ mới: ${title}`,
      text: `Chào ${assignee.fullName},\n\nBạn vừa được giao nhiệm vụ mới từ ${auth.user.fullName}:\n- Nội dung: ${title}\n${task.class ? `- Lớp: ${task.class.classCode}\n` : ""}- Hạn chót: ${dueAt.toLocaleString("vi-VN")}\n${body.description ? `- Ghi chú: ${body.description}\n` : ""}\nVui lòng đăng nhập hệ thống để theo dõi và hoàn tất đúng hạn.`,
    });

    return NextResponse.json({ task });
  } catch (err) {
    console.error("Create task error:", err);
    return NextResponse.json({ error: "Không thể giao nhiệm vụ" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const { id, action } = body;
    if (!id) return NextResponse.json({ error: "Thiếu ID nhiệm vụ" }, { status: 400 });

    const task = await prisma.task.findUnique({
      where: { id },
      include: {
        assignee: true,
        class: { select: { classCode: true } },
      },
    });
    if (!task) return NextResponse.json({ error: "Không tìm thấy nhiệm vụ" }, { status: 404 });

    // Hành động Nhắc nhở / Cảnh báo trễ hẹn (Web + Email)
    if (action === "remind" || action === "warn") {
      if (!isManagerOrAbove(auth.user.role)) {
        return NextResponse.json({ error: "Không có quyền gửi nhắc nhở/cảnh báo" }, { status: 403 });
      }
      const level: WarningLevel = action === "warn" ? "WARNING" : "REMINDER";
      const label = action === "warn" ? "Cảnh báo trễ hạn" : "Nhắc nhở công việc";
      const customMsg =
        String(body.message || "").trim() ||
        `Nhiệm vụ "${task.title}" ${task.class ? `(lớp ${task.class.classCode}) ` : ""}có hạn chót ${task.dueAt.toLocaleString("vi-VN")}. Vui lòng khẩn trương hoàn tất và cập nhật tiến độ trên hệ thống.`;

      const emailRes = await sendSystemEmail({
        to: task.assignee.email,
        subject: `[${label}] ${task.title}`,
        text: `Chào ${task.assignee.fullName},\n\n${customMsg}\n\nNgười gửi: ${auth.user.fullName}`,
      });

      await prisma.$transaction([
        prisma.task.update({
          where: { id },
          data: {
            remindedCount: { increment: 1 },
            lastRemindedAt: new Date(),
          },
        }),
        prisma.warning.create({
          data: {
            targetUserId: task.assigneeId,
            issuedById: auth.user.id,
            taskId: task.id,
            classId: task.classId,
            level,
            title: `${label}: ${task.title}`,
            message: customMsg,
            emailSent: emailRes.sent,
          },
        }),
      ]);

      return NextResponse.json({ ok: true, emailStatus: emailRes.status });
    }

    // Cập nhật trạng thái hoàn thành / đang làm (TG hoặc quản lý)
    if (auth.user.role === "TA" && task.assigneeId !== auth.user.id) {
      return NextResponse.json({ error: "Bạn không có quyền sửa nhiệm vụ của người khác" }, { status: 403 });
    }

    const nextStatus = body.status as TaskStatus;
    const updated = await prisma.task.update({
      where: { id },
      data: {
        status: nextStatus,
        completedAt: nextStatus === "DONE" ? new Date() : null,
        completionNote: body.completionNote !== undefined ? body.completionNote : task.completionNote,
      },
    });

    return NextResponse.json({ task: updated });
  } catch (err) {
    console.error("Update task error:", err);
    return NextResponse.json({ error: "Không thể cập nhật nhiệm vụ" }, { status: 400 });
  }
}
