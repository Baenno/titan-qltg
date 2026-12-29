import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  // Tự động đánh dấu các task quá hạn của user hiện tại
  const now = new Date();
  await prisma.task.updateMany({
    where: {
      assigneeId: user.id,
      status: { in: ["PENDING", "IN_PROGRESS"] },
      dueAt: { lt: now },
    },
    data: { status: "OVERDUE" },
  });

  const [unreadWarnings, overdueTasks, unreadAnnouncements] = await Promise.all([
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
      where: { assigneeId: user.id, status: "OVERDUE" },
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
  ]);

  return NextResponse.json({
    user,
    unreadWarnings,
    overdueTasks,
    unreadAnnouncements,
  });
}
