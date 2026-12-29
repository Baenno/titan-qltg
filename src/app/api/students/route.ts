import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildClassAccessWhere, canAccessClass } from "@/lib/scope";
import { normalizePhone, normalizeStudentCode } from "@/lib/class-parser";
import type { EnrollmentStatus } from "@prisma/client";

export async function GET(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const search = (searchParams.get("search") || "").trim();
  const grade = searchParams.get("grade") || "";
  const status = (searchParams.get("status") || "") as EnrollmentStatus | "";
  const classId = searchParams.get("classId") || "";
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = Math.min(100, Math.max(10, Number(searchParams.get("pageSize") || 25)));

  const accessWhere = await buildClassAccessWhere(auth.user.id, auth.user.role);
  const restrictByClass = auth.user.role !== "ADMIN" && auth.user.role !== "ACADEMIC_AFFAIRS";

  const where = {
    AND: [
      restrictByClass ? { enrollments: { some: { class: accessWhere } } } : {},
      classId ? { enrollments: { some: { classId } } } : {},
      grade ? { currentGrade: Number(grade) } : {},
      status ? { status } : {},
      search
        ? {
            OR: [
              { studentCode: { contains: search, mode: "insensitive" as const } },
              { fullName: { contains: search, mode: "insensitive" as const } },
              { contactPhone: { contains: search, mode: "insensitive" as const } },
              { schoolName: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {},
    ],
  };

  const [total, students] = await Promise.all([
    prisma.student.count({ where }),
    prisma.student.findMany({
      where,
      include: {
        enrollments: {
          include: {
            class: {
              select: {
                id: true,
                classCode: true,
                grade: true,
                campus: { select: { name: true } },
                subject: { select: { name: true } },
              },
            },
          },
        },
      },
      orderBy: [{ fullName: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return NextResponse.json({
    students,
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS", "MANAGEMENT_TEAM"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const studentCode = normalizeStudentCode(body.studentCode);
    const fullName = String(body.fullName || "").trim();
    if (!studentCode || !fullName) {
      return NextResponse.json({ error: "Vui lòng nhập Mã HS và Họ tên" }, { status: 400 });
    }

    const student = await prisma.student.upsert({
      where: { studentCode },
      update: {
        fullName,
        gender: body.gender || null,
        dateOfBirth: body.dateOfBirth || null,
        schoolName: body.schoolName || null,
        contactName: body.contactName || null,
        contactPhone: normalizePhone(body.contactPhone),
        secondaryPhone: body.secondaryPhone || null,
        email: body.email || null,
        currentGrade: body.currentGrade ? Number(body.currentGrade) : null,
      },
      create: {
        studentCode,
        fullName,
        gender: body.gender || null,
        dateOfBirth: body.dateOfBirth || null,
        schoolName: body.schoolName || null,
        contactName: body.contactName || null,
        contactPhone: normalizePhone(body.contactPhone),
        secondaryPhone: body.secondaryPhone || null,
        email: body.email || null,
        currentGrade: body.currentGrade ? Number(body.currentGrade) : null,
      },
    });

    if (Array.isArray(body.classIds)) {
      for (const cid of body.classIds) {
        await prisma.classStudent.upsert({
          where: { classId_studentId: { classId: cid, studentId: student.id } },
          update: { status: "ACTIVE" },
          create: { classId: cid, studentId: student.id, status: "ACTIVE" },
        });
      }
    }

    return NextResponse.json({ student });
  } catch (err) {
    console.error("Create student error:", err);
    return NextResponse.json({ error: "Không thể lưu thông tin học sinh" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();

    // Cập nhật trạng thái học sinh trong 1 lớp cụ thể (Đang học / Bảo lưu / Nghỉ học / Chuyển lớp)
    if (body.action === "update_enrollment") {
      const { classId, studentId, status, statusNote } = body;
      const allowed = await canAccessClass(auth.user.id, auth.user.role, classId);
      if (!allowed) {
        return NextResponse.json({ error: "Không có quyền thao tác lớp này" }, { status: 403 });
      }
      const updated = await prisma.classStudent.update({
        where: { classId_studentId: { classId, studentId } },
        data: {
          status: status as EnrollmentStatus,
          statusNote: statusNote || null,
          statusChangedAt: new Date(),
        },
      });
      return NextResponse.json({ enrollment: updated });
    }

    // Cập nhật trạng thái chung của học sinh
    if (body.id) {
      if (auth.user.role === "TA") {
        return NextResponse.json({ error: "Chỉ quản lý trở lên mới sửa hồ sơ chung" }, { status: 403 });
      }
      const updated = await prisma.student.update({
        where: { id: body.id },
        data: {
          ...(body.status ? { status: body.status as EnrollmentStatus } : {}),
          ...(body.note !== undefined ? { note: body.note } : {}),
          ...(body.currentGrade !== undefined ? { currentGrade: Number(body.currentGrade) } : {}),
        },
      });
      return NextResponse.json({ student: updated });
    }

    return NextResponse.json({ error: "Yêu cầu không hợp lệ" }, { status: 400 });
  } catch (err) {
    console.error("Update student error:", err);
    return NextResponse.json({ error: "Không thể cập nhật trạng thái học sinh" }, { status: 400 });
  }
}
