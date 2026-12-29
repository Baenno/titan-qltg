import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildClassAccessWhere } from "@/lib/scope";

export async function GET() {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { user } = auth;

  // Cập nhật các task quá hạn
  await prisma.task.updateMany({
    where: {
      status: { in: ["PENDING", "IN_PROGRESS"] },
      dueAt: { lt: new Date() },
    },
    data: { status: "OVERDUE" },
  });

  const classWhere = await buildClassAccessWhere(user.id, user.role);

  const [
    totalClasses,
    totalStudents,
    totalTAs,
    totalTeachers,
    myTasksCount,
    overdueTasksCount,
    recentClasses,
    overdueTasks,
    campusStats,
  ] = await Promise.all([
    prisma.class.count({ where: { AND: [{ isActive: true }, classWhere] } }),
    user.role === "ADMIN" || user.role === "ACADEMIC_AFFAIRS"
      ? prisma.student.count({ where: { status: "ACTIVE" } })
      : prisma.classStudent.count({
          where: {
            status: "ACTIVE",
            class: classWhere,
          },
        }),
    prisma.user.count({ where: { role: "TA", isActive: true } }),
    prisma.teacher.count({ where: { isActive: true } }),
    prisma.task.count({
      where:
        user.role === "TA"
          ? { assigneeId: user.id, status: { not: "DONE" } }
          : { status: { not: "DONE" } },
    }),
    prisma.task.count({
      where:
        user.role === "TA"
          ? { assigneeId: user.id, status: "OVERDUE" }
          : { status: "OVERDUE" },
    }),
    prisma.class.findMany({
      where: { AND: [{ isActive: true }, classWhere] },
      include: {
        campus: { select: { name: true, code: true } },
        subject: { select: { name: true, code: true } },
        tas: { include: { ta: { select: { id: true, fullName: true, phone: true } } } },
        _count: { select: { students: { where: { status: "ACTIVE" } } } },
      },
      orderBy: { classCode: "asc" },
      take: 12,
    }),
    prisma.task.findMany({
      where:
        user.role === "TA"
          ? { assigneeId: user.id, status: { in: ["OVERDUE", "PENDING", "IN_PROGRESS"] } }
          : { status: { in: ["OVERDUE", "PENDING", "IN_PROGRESS"] } },
      include: {
        assignee: { select: { id: true, fullName: true, email: true } },
        class: { select: { id: true, classCode: true } },
      },
      orderBy: [{ status: "desc" }, { dueAt: "asc" }],
      take: 10,
    }),
    prisma.campus.findMany({
      where: { isActive: true },
      include: {
        _count: { select: { classes: { where: { isActive: true } } } },
      },
      orderBy: { code: "asc" },
    }),
  ]);

  return NextResponse.json({
    stats: {
      totalClasses,
      totalStudents,
      totalTAs,
      totalTeachers,
      pendingTasks: myTasksCount,
      overdueTasks: overdueTasksCount,
    },
    recentClasses,
    overdueTasks,
    campusStats,
  });
}
