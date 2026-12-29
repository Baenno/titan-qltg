import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendSystemEmail } from "@/lib/email";
import type { WarningLevel } from "@prisma/client";

export async function GET() {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const warnings = await prisma.warning.findMany({
    where: auth.user.role === "TA" ? { targetUserId: auth.user.id } : {},
    include: {
      targetUser: { select: { id: true, fullName: true, email: true } },
      issuedBy: { select: { id: true, fullName: true, role: true } },
      class: { select: { id: true, classCode: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ warnings });
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS", "MANAGEMENT_TEAM"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const targetUser = await prisma.user.findUnique({ where: { id: body.targetUserId } });
    if (!targetUser) {
      return NextResponse.json({ error: "Không tìm thấy người nhận cảnh báo" }, { status: 404 });
    }

    const level = (body.level as WarningLevel) || "WARNING";
    const title = String(body.title || "").trim();
    const message = String(body.message || "").trim();

    const emailRes = await sendSystemEmail({
      to: targetUser.email,
      subject: `[TITAN EDUCATION - ${level === "SEVERE" ? "Cảnh báo nghiêm trọng" : level === "WARNING" ? "Cảnh báo" : "Nhắc nhở"}] ${title}`,
      text: `Chào ${targetUser.fullName},\n\n${message}\n\nNgười gửi: ${auth.user.fullName}`,
    });

    const warning = await prisma.warning.create({
      data: {
        targetUserId: targetUser.id,
        issuedById: auth.user.id,
        classId: body.classId || null,
        level,
        title,
        message,
        emailSent: emailRes.sent,
      },
    });

    return NextResponse.json({ warning, emailStatus: emailRes.status });
  } catch (err) {
    console.error("Create warning error:", err);
    return NextResponse.json({ error: "Không thể gửi cảnh báo" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await req.json();
  if (body.markAllRead) {
    await prisma.warning.updateMany({
      where: { targetUserId: auth.user.id, isRead: false },
      data: { isRead: true },
    });
    return NextResponse.json({ ok: true });
  }

  if (body.id) {
    await prisma.warning.updateMany({
      where: { id: body.id, targetUserId: auth.user.id },
      data: { isRead: true },
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Thiếu tham số" }, { status: 400 });
}
