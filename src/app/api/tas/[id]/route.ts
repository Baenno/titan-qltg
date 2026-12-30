import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS", "MANAGEMENT_TEAM", "CONSULTANT"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const monthKey = new Date().toISOString().slice(0, 7);

  const ta = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      birthYear: true,
      permanentAddress: true,
      temporaryAddress: true,
      university: true,
      major: true,
      isActive: true,
      classAssignments: {
        include: {
          class: {
            include: {
              campus: { select: { name: true, code: true } },
              subject: { select: { name: true } },
              _count: { select: { students: { where: { status: "ACTIVE" } } } },
            },
          },
        },
      },
      workTimesheets: {
        where: { personType: "TA" },
        include: { class: { select: { classCode: true, campus: { select: { name: true } } } } },
        orderBy: { workDate: "desc" },
        take: 40,
      },
      meetingAttendances: {
        include: {
          meeting: { select: { title: true, meetingDate: true } },
          campus: { select: { name: true } },
        },
        orderBy: { meeting: { meetingDate: "desc" } },
        take: 12,
      },
      assignedTasks: {
        include: {
          class: { select: { classCode: true } },
          creator: { select: { fullName: true } },
        },
        orderBy: [{ status: "desc" }, { dueAt: "asc" }],
        take: 30,
      },
    },
  });

  if (!ta) {
    return NextResponse.json({ error: "Không tìm thấy Trợ giảng" }, { status: 404 });
  }

  const monthShifts = ta.workTimesheets.filter((w) => w.monthKey === monthKey);
  const totalShifts = monthShifts.length;
  const absentShifts = monthShifts.filter(
    (w) => w.status === "ABSENT_EXCUSED" || w.status === "ABSENT_UNEXCUSED"
  ).length;
  const lateShifts = monthShifts.filter((w) => w.status === "LATE").length;
  const absencePct = totalShifts > 0 ? Number(((absentShifts / totalShifts) * 100).toFixed(1)) : 0;

  return NextResponse.json({
    ta,
    monthStats: { monthKey, totalShifts, absentShifts, lateShifts, absencePct },
  });
}
