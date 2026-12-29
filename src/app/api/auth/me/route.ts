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
  ]);

  return NextResponse.json({
    user,
    unreadWarnings,
    overdueTasks,
    unreadAnnouncements,
  });
}
