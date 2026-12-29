import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendSystemEmail } from "@/lib/email";

export async function GET() {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const totalTAs = await prisma.user.count({ where: { role: "TA", isActive: true } });

  const announcements = await prisma.announcement.findMany({
    where: { isActive: true },
    include: {
      createdBy: { select: { fullName: true, role: true } },
      reads: {
        include: { user: { select: { id: true, fullName: true, email: true } } },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  const data = announcements.map((a) => ({
    ...a,
    readCount: a.reads.length,
    totalTAs,
    isReadByMe: a.reads.some((r) => r.userId === auth.user!.id),
  }));

  return NextResponse.json({ announcements: data });
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const title = String(body.title || "").trim();
    const content = String(body.content || "").trim();
    const priority = String(body.priority || "IMPORTANT");
    const sendEmail = Boolean(body.sendEmail);

    if (!title || !content) {
      return NextResponse.json({ error: "Vui lòng nhập tiêu đề và nội dung thông báo" }, { status: 400 });
    }

    const announcement = await prisma.announcement.create({
      data: {
        title,
        content,
        priority,
        createdById: auth.user.id,
      },
    });

    if (sendEmail) {
      const tas = await prisma.user.findMany({
        where: { role: "TA", isActive: true },
        select: { email: true, fullName: true },
      });
      for (const ta of tas) {
        await sendSystemEmail({
          to: ta.email,
          subject: `[TITAN EDUCATION - Thông báo] ${title}`,
          text: `Chào ${ta.fullName},\n\n${content}\n\nTrân trọng,\n${auth.user.fullName} - TITAN EDUCATION`,
        });
      }
    }

    return NextResponse.json({ announcement });
  } catch (err) {
    console.error("Create announcement error:", err);
    return NextResponse.json({ error: "Không thể gửi thông báo" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    if (body.announcementId) {
      await prisma.announcementRead.upsert({
        where: {
          announcementId_userId: {
            announcementId: String(body.announcementId),
            userId: auth.user.id,
          },
        },
        update: {},
        create: {
          announcementId: String(body.announcementId),
          userId: auth.user.id,
        },
      });
      return NextResponse.json({ ok: true });
    }

    if (Array.isArray(body.announcementIds)) {
      for (const aid of body.announcementIds) {
        await prisma.announcementRead.upsert({
          where: { announcementId_userId: { announcementId: String(aid), userId: auth.user.id } },
          update: {},
          create: { announcementId: String(aid), userId: auth.user.id },
        });
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Thiếu mã thông báo" }, { status: 400 });
  } catch (err) {
    console.error("Read announcement error:", err);
    return NextResponse.json({ error: "Lỗi xác nhận đã đọc" }, { status: 400 });
  }
}
