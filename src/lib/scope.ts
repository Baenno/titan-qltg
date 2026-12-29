import { prisma } from "./prisma";
import type { Prisma, Role } from "@prisma/client";

/**
 * Tạo điều kiện lọc Class theo quyền truy cập của người dùng:
 * - ADMIN, ACADEMIC_AFFAIRS: toàn bộ lớp
 * - MANAGEMENT_TEAM: các lớp khớp với ManagerScope (theo campusId / campusId+grade / classId)
 * - TA: các lớp được phân công trong ClassTA
 */
export async function buildClassAccessWhere(
  userId: string,
  role: Role
): Promise<Prisma.ClassWhereInput> {
  if (role === "ADMIN" || role === "ACADEMIC_AFFAIRS") {
    return {};
  }

  if (role === "TA") {
    return {
      tas: {
        some: { taId: userId },
      },
    };
  }

  // MANAGEMENT_TEAM
  const scopes = await prisma.managerScope.findMany({
    where: { managerId: userId },
  });

  if (scopes.length === 0) {
    // Nếu chưa được phân phạm vi cụ thể, không trả về lớp nào để đảm bảo an toàn
    return { id: "__no_scope__" };
  }

  const orConditions: Prisma.ClassWhereInput[] = [];
  for (const s of scopes) {
    if (s.classId) {
      orConditions.push({ id: s.classId });
    } else if (s.campusId && s.grade !== null) {
      orConditions.push({ campusId: s.campusId, grade: s.grade });
    } else if (s.campusId) {
      orConditions.push({ campusId: s.campusId });
    }
  }

  return orConditions.length > 0 ? { OR: orConditions } : { id: "__no_scope__" };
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
