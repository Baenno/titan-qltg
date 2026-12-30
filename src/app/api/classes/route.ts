import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildClassAccessWhere } from "@/lib/scope";
import { parseClassCode, parseTeachersField, parseDaysOfWeek, parseTimeRange } from "@/lib/class-parser";
import { resolveOfficialSchedule } from "@/lib/schedule-rules";

export async function GET(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const campusId = searchParams.get("campusId") || "";
  const subjectId = searchParams.get("subjectId") || "";
  const grade = searchParams.get("grade") || "";
  const noTA = searchParams.get("noTA") === "true";
  const myScope = searchParams.get("myScope") === "true";
  const search = (searchParams.get("search") || "").trim();
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = Math.min(100, Math.max(10, Number(searchParams.get("pageSize") || 30)));

  const accessWhere = await buildClassAccessWhere(auth.user.id, auth.user.role, {
    myScopeOnly: myScope,
  });

  const where = {
    AND: [
      accessWhere,
      { isActive: true },
      campusId ? { campusId } : {},
      subjectId ? { subjectId } : {},
      grade ? { grade: Number(grade) } : {},
      noTA ? { tas: { none: {} } } : {},
      search
        ? {
            OR: [
              { classCode: { contains: search, mode: "insensitive" as const } },
              { rawTeachers: { contains: search, mode: "insensitive" as const } },
              { tas: { some: { ta: { fullName: { contains: search, mode: "insensitive" as const } } } } },
            ],
          }
        : {},
    ],
  };

  const [total, classes] = await Promise.all([
    prisma.class.count({ where }),
    prisma.class.findMany({
      where,
      include: {
        campus: { select: { id: true, code: true, name: true } },
        subject: { select: { id: true, code: true, name: true } },
        teachers: {
          include: { teacher: { select: { id: true, fullName: true } } },
        },
        tas: {
          include: { ta: { select: { id: true, fullName: true, phone: true, email: true } } },
        },
        _count: {
          select: {
            students: { where: { status: "ACTIVE" } },
            sessions: true,
          },
        },
      },
      orderBy: [{ campus: { code: "asc" } }, { grade: "asc" }, { classCode: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return NextResponse.json({
    classes,
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const classCode = String(body.classCode || "").trim();
    if (!classCode) {
      return NextResponse.json({ error: "Vui lòng nhập mã lớp" }, { status: 400 });
    }

    const parsed = parseClassCode(classCode);

    let campusId = body.campusId as string | undefined;
    if (!campusId) {
      const campus = await prisma.campus.findUnique({ where: { code: parsed.campusCode } });
      campusId = campus?.id;
    }
    if (!campusId) {
      return NextResponse.json({ error: `Không tìm thấy cơ sở cho mã lớp ${classCode}` }, { status: 400 });
    }

    let subjectId = body.subjectId as string | undefined;
    if (!subjectId) {
      const subject = await prisma.subject.findUnique({ where: { code: parsed.subjectCode } });
      subjectId = subject?.id;
    }
    if (!subjectId) {
      return NextResponse.json({ error: `Không tìm thấy môn học cho mã lớp ${classCode}` }, { status: 400 });
    }

    const resolvedGrade = body.grade ? Number(body.grade) : parsed.grade;
    const official = resolveOfficialSchedule(
      parsed.rawCode,
      parsed.subjectCode,
      resolvedGrade,
      body.shiftCode ?? parsed.shiftCode
    );
    const daysOfWeekStr = body.daysOfWeek
      ? String(body.daysOfWeek).trim()
      : official?.daysOfWeek || null;
    const timeRangeStr = body.timeRange
      ? String(body.timeRange).trim()
      : official?.timeRange || null;
    const scheduleDays = parseDaysOfWeek(daysOfWeekStr);
    const { startTime, endTime } = parseTimeRange(timeRangeStr);

    const cls = await prisma.class.create({
      data: {
        classCode: parsed.rawCode,
        campusId,
        subjectId,
        grade: resolvedGrade,
        shiftCode: body.shiftCode ?? parsed.shiftCode,
        sectionNo: body.sectionNo ?? parsed.sectionNo,
        isSpecialized: body.isSpecialized ?? parsed.isSpecialized,
        daysOfWeek: daysOfWeekStr,
        scheduleDays,
        startTime,
        endTime,
        timeRange: timeRangeStr,
        rawTeachers: body.rawTeachers ? String(body.rawTeachers).trim() : null,
      },
    });

    if (body.rawTeachers) {
      const teachers = parseTeachersField(String(body.rawTeachers));
      for (const pt of teachers) {
        const teacher = await prisma.teacher.upsert({
          where: { fullName: pt.fullName },
          update: {},
          create: { fullName: pt.fullName },
        });
        await prisma.classTeacher.create({
          data: { classId: cls.id, teacherId: teacher.id, dayLabel: pt.dayLabel || "" },
        });
      }
    }

    if (body.taId) {
      await prisma.classTA.create({
        data: { classId: cls.id, taId: String(body.taId) },
      });
    }

    return NextResponse.json({ class: cls });
  } catch (err) {
    console.error("Create class error:", err);
    return NextResponse.json({ error: "Không thể tạo lớp (mã lớp có thể đã tồn tại)" }, { status: 400 });
  }
}
