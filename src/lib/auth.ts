import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "./prisma";
import type { Role } from "@prisma/client";

const COOKIE_NAME = "qltg_session";

function getSecretKey() {
  const secret = process.env.JWT_SECRET || "qltg-fallback-secret-key-2026";
  return new TextEncoder().encode(secret);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function generateTempPassword(length = 8): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export interface SessionPayload {
  userId: string;
  role: Role;
  email: string;
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.userId || !payload.role || !payload.email) return null;
    return {
      userId: String(payload.userId),
      role: payload.role as Role,
      email: String(payload.email),
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      role: true,
      mustChangePassword: true,
      isActive: true,
      birthYear: true,
      university: true,
      major: true,
    },
  });

  if (!user || !user.isActive) return null;
  return user;
}

export async function requireRole(allowedRoles?: Role[]) {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Chưa đăng nhập", status: 401 as const, user: null };
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return { error: "Bạn không có quyền thực hiện thao tác này", status: 403 as const, user: null };
  }
  return { error: null, status: 200 as const, user };
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Quản trị viên (Admin)",
  ACADEMIC_AFFAIRS: "Phòng Giáo vụ",
  MANAGEMENT_TEAM: "Tổ Quản lý",
  CONSULTANT: "Tư vấn cơ sở",
  TA: "Trợ giảng",
};
