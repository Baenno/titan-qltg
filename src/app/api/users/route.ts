import { NextResponse } from "next/server";
import { requireRole, hashPassword, generateTempPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/class-parser";
import { sendSystemEmail } from "@/lib/email";
import type { Role } from "@prisma/client";

export async function GET(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS", "MANAGEMENT_TEAM"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const roleFilter = searchParams.get("role") as Role | null;
  const search = (searchParams.get("search") || "").trim();

  const users = await prisma.user.findMany({
    where: {
      ...(roleFilter ? { role: roleFilter } : {}),
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
              { phone: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      role: true,
      mustChangePassword: true,
      isActive: true,
      birthYear: true,
      permanentAddress: true,
      temporaryAddress: true,
      university: true,
      major: true,
      createdAt: true,
      classAssignments: {
        include: { class: { select: { id: true, classCode: true, campus: { select: { name: true } } } } },
      },
      managerScopes: {
        include: {
          campus: { select: { id: true, name: true, code: true } },
          subject: { select: { id: true, name: true, code: true } },
          class: { select: { id: true, classCode: true } },
        },
      },
      _count: {
        select: {
          assignedTasks: { where: { status: "OVERDUE" } },
          receivedWarnings: true,
        },
      },
    },
    orderBy: [{ role: "asc" }, { fullName: "asc" }],
  });

  return NextResponse.json({ users });
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const fullName = String(body.fullName || "").trim();
    const role = (body.role || "TA") as Role;

    if (!email || !fullName) {
      return NextResponse.json({ error: "Thiếu họ tên hoặc email" }, { status: 400 });
    }
    if (role === "ADMIN" && auth.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Chỉ Admin mới được tạo tài khoản Admin" }, { status: 403 });
    }

    const tempPassword = body.password ? String(body.password) : generateTempPassword(8);
    const passwordHash = await hashPassword(tempPassword);
    const phone = normalizePhone(body.phone);

    const user = await prisma.user.create({
      data: {
        email,
        fullName,
        phone,
        role,
        passwordHash,
        mustChangePassword: true,
        birthYear: body.birthYear ? Number(body.birthYear) : null,
        permanentAddress: body.permanentAddress ? String(body.permanentAddress).trim() : null,
        temporaryAddress: body.temporaryAddress ? String(body.temporaryAddress).trim() : null,
        university: body.university ? String(body.university).trim() : null,
        major: body.major ? String(body.major).trim() : null,
      },
    });

    await sendSystemEmail({
      to: email,
      subject: "[TITAN EDUCATION] Thông tin tài khoản đăng nhập hệ thống",
      text: `Chào ${fullName},\n\nTài khoản của bạn trên hệ thống Quản lý Trợ giảng đã được tạo:\n- Email: ${email}\n- Mật khẩu tạm: ${tempPassword}\n\nVui lòng đăng nhập và đổi mật khẩu ở lần đầu tiên.`,
    });

    return NextResponse.json({
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
      tempPassword,
    });
  } catch (err) {
    console.error("Create user error:", err);
    return NextResponse.json(
      { error: "Không thể tạo tài khoản (email hoặc SĐT đã tồn tại)" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const { id, action } = body;
    if (!id) return NextResponse.json({ error: "Thiếu ID người dùng" }, { status: 400 });

    if (action === "reset_password") {
      const tempPassword = generateTempPassword(8);
      const passwordHash = await hashPassword(tempPassword);
      const updated = await prisma.user.update({
        where: { id },
        data: { passwordHash, mustChangePassword: true },
      });
      await sendSystemEmail({
        to: updated.email,
        subject: "[TITAN EDUCATION] Mật khẩu của bạn đã được cấp lại",
        text: `Chào ${updated.fullName},\n\nMật khẩu tạm mới của bạn là: ${tempPassword}\nVui lòng đăng nhập và đổi mật khẩu ngay.`,
      });
      return NextResponse.json({ ok: true, tempPassword });
    }

    if (action === "update_scopes") {
      // Phân phạm vi cơ sở / môn / khối / chuyên / lớp không TG cho Tổ QL, Giáo vụ, Tư vấn
      const scopes: Array<{
        campusId?: string | null;
        subjectId?: string | null;
        minGrade?: number | string | null;
        maxGrade?: number | string | null;
        onlySpecialized?: boolean;
        onlyNoTA?: boolean;
        classId?: string | null;
      }> = Array.isArray(body.scopes) ? body.scopes : [];

      await prisma.$transaction([
        prisma.managerScope.deleteMany({ where: { managerId: id } }),
        ...(scopes.length > 0
          ? [
              prisma.managerScope.createMany({
                data: scopes.map((s) => ({
                  managerId: id,
                  campusId: s.campusId || null,
                  subjectId: s.subjectId || null,
                  minGrade:
                    s.minGrade !== undefined && s.minGrade !== null && s.minGrade !== ""
                      ? Number(s.minGrade)
                      : null,
                  maxGrade:
                    s.maxGrade !== undefined && s.maxGrade !== null && s.maxGrade !== ""
                      ? Number(s.maxGrade)
                      : null,
                  onlySpecialized: Boolean(s.onlySpecialized),
                  onlyNoTA: Boolean(s.onlyNoTA),
                  classId: s.classId || null,
                })),
              }),
            ]
          : []),
      ]);
      return NextResponse.json({ ok: true });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(body.fullName !== undefined ? { fullName: String(body.fullName).trim() } : {}),
        ...(body.phone !== undefined ? { phone: normalizePhone(body.phone) } : {}),
        ...(body.role !== undefined ? { role: body.role as Role } : {}),
        ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
        ...(body.university !== undefined ? { university: body.university || null } : {}),
        ...(body.major !== undefined ? { major: body.major || null } : {}),
      },
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("Update user error:", err);
    return NextResponse.json({ error: "Không thể cập nhật tài khoản" }, { status: 400 });
  }
}
