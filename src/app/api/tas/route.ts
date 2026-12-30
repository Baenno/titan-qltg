import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * Tra cứu danh sách Trợ giảng nhanh cho Admin, Phòng Giáo vụ, Tổ Quản lý và Tư vấn cơ sở
 */
export async function GET(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS", "MANAGEMENT_TEAM", "CONSULTANT"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const search = (searchParams.get("search") || "").trim();
  const campusId = searchParams.get("campusId") || "";
  const monthKey = new Date().toISOString().slice(0, 7);

  const tas = await prisma.user.findMany({
    where: {
      role: "TA",
      isActive: true,
      ...(campusId
        ? { classAssignments: { some: { class: { campusId } } } }
        : {}),
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: "insensitive" } },
              { phone: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
              { permanentAddress: { contains: search, mode: "insensitive" } },
              { temporaryAddress: { contains: search, mode: "insensitive" } },
              { university: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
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
      classAssignments: {
        include: {
          class: {
            select: {
              id: true,
              classCode: true,
              campus: { select: { name: true, code: true } },
            },
          },
        },
      },
      workTimesheets: {
        where: { monthKey, personType: "TA" },
        select: { status: true },
      },
      assignedTasks: {
        select: { status: true },
      },
    },
    orderBy: { fullName: "asc" },
  });

  const result = tas.map((t) => {
    const totalShifts = t.workTimesheets.length;
    const absentShifts = t.workTimesheets.filter(
      (w) => w.status === "ABSENT_EXCUSED" || w.status === "ABSENT_UNEXCUSED"
    ).length;
    const lateShifts = t.workTimesheets.filter((w) => w.status === "LATE").length;
    const absencePct = totalShifts > 0 ? Number(((absentShifts / totalShifts) * 100).toFixed(1)) : 0;

    const totalTasks = t.assignedTasks.length;
    const doneTasks = t.assignedTasks.filter((tk) => tk.status === "DONE").length;
    const overdueTasks = t.assignedTasks.filter((tk) => tk.status === "OVERDUE").length;

    return {
      id: t.id,
      fullName: t.fullName,
      email: t.email,
      phone: t.phone,
      birthYear: t.birthYear,
      permanentAddress: t.permanentAddress,
      temporaryAddress: t.temporaryAddress,
      university: t.university,
      major: t.major,
      classes: t.classAssignments.map((ca) => ca.class),
      attendance: { totalShifts, absentShifts, lateShifts, absencePct, monthKey },
      tasks: { totalTasks, doneTasks, overdueTasks },
    };
  });

  return NextResponse.json({ tas: result });
}
