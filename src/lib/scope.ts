import { prisma } from "./prisma";
import type { Prisma, Role } from "@prisma/client";

/**
 * Chuyển danh sách quy tắc ManagerScope của 1 nhân sự thành điều kiện lọc Prisma ClassWhereInput.
 * Trong 1 dòng quy tắc: các điều kiện kết hợp AND (Cơ sở + Môn + Khối + Chuyên + Không TG).
 * Giữa nhiều dòng quy tắc: kết hợp OR.
 */
async function buildScopesWhere(userId: string): Promise<Prisma.ClassWhereInput> {
  const scopes = await prisma.managerScope.findMany({
    where: { managerId: userId },
  });

  if (scopes.length === 0) {
    return { id: "__no_scope__" };
  }

  const orConditions: Prisma.ClassWhereInput[] = [];
  for (const s of scopes) {
    if (s.classId) {
      orConditions.push({ id: s.classId });
      continue;
    }

    const cond: Prisma.ClassWhereInput = {};
    if (s.campusId) cond.campusId = s.campusId;
    if (s.subjectId) cond.subjectId = s.subjectId;

    if (s.minGrade !== null || s.maxGrade !== null) {
      cond.grade = {
        ...(s.minGrade !== null ? { gte: s.minGrade } : {}),
        ...(s.maxGrade !== null ? { lte: s.maxGrade } : {}),
      };
    }

    if (s.onlySpecialized) {
      cond.isSpecialized = true;
    }

    if (s.onlyNoTA) {
      cond.tas = { none: {} };
    }

    orConditions.push(cond);
  }

  return orConditions.length > 0 ? { OR: orConditions } : { id: "__no_scope__" };
}

/**
 * Tạo điều kiện lọc Class theo quyền truy cập của người dùng:
 * - ADMIN: toàn bộ lớp
 * - ACADEMIC_AFFAIRS: toàn bộ lớp (nếu myScopeOnly=true sẽ lọc đúng lớp được giao trực tiếp như K.Oanh / H.Anh)
 * - MANAGEMENT_TEAM & CONSULTANT: các lớp khớp với ManagerScope
 * - TA: các lớp được phân công trong ClassTA
 */
export async function buildClassAccessWhere(
  userId: string,
  role: Role,
  options?: { myScopeOnly?: boolean }
): Promise<Prisma.ClassWhereInput> {
  if (role === "ADMIN") {
    return {};
  }

  if (role === "ACADEMIC_AFFAIRS") {
    if (options?.myScopeOnly) {
      return buildScopesWhere(userId);
    }
    return {};
  }

  if (role === "TA") {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    return {
      OR: [
        {
          tas: {
            some: { taId: userId },
          },
        },
        {
          substitutes: {
            some: {
              substituteTaId: userId,
              isActive: true,
              endDate: { gte: todayStart },
            },
          },
        },
      ],
    };
  }

  // MANAGEMENT_TEAM & CONSULTANT
  return buildScopesWhere(userId);
}

export async function canAccessClass(
  userId: string,
  role: Role,
  classId: string
): Promise<boolean> {
  if (role === "ADMIN" || role === "ACADEMIC_AFFAIRS") return true;
  const where = await buildClassAccessWhere(userId, role);
  const count = await prisma.class.count({
    where: {
      AND: [{ id: classId }, where],
    },
  });
  return count > 0;
}

export function isManagerOrAbove(role: Role): boolean {
  return role === "ADMIN" || role === "ACADEMIC_AFFAIRS" || role === "MANAGEMENT_TEAM";
}

export function isAdminOrAcademic(role: Role): boolean {
  return role === "ADMIN" || role === "ACADEMIC_AFFAIRS";
}
