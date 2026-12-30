import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessClass } from "@/lib/scope";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { id: classId } = await context.params;
  if (!(await canAccessClass(auth.user.id, auth.user.role, classId))) {
    return NextResponse.json({ error: "Không có quyền truy cập lớp này" }, { status: 403 });
  }

  const cls = await prisma.class.findUnique({
    where: { id: classId },
    select: { id: true, campusId: true, grade: true },
  });
  if (!cls) return NextResponse.json({ error: "Không tìm thấy lớp" }, { status: 404 });

  const [campaigns, logs] = await Promise.all([
    prisma.parentCallCampaign.findMany({
      where: {
        AND: [
          { OR: [{ campusId: null }, { campusId: cls.campusId }] },
          { OR: [{ grade: null }, { grade: cls.grade }] },
        ],
      },
      orderBy: { dueAt: "desc" },
      take: 12,
    }),
    prisma.parentCallLog.findMany({
      where: { classId },
    }),
  ]);

  return NextResponse.json({ campaigns, logs });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { id: classId } = await context.params;
  if (!(await canAccessClass(auth.user.id, auth.user.role, classId))) {
    return NextResponse.json({ error: "Không có quyền lưu dữ liệu lớp này" }, { status: 403 });
  }
  if (auth.user.role !== "ADMIN" && auth.user.role !== "TA") {
    return NextResponse.json(
      { error: "Chỉ Trợ giảng (hoặc Admin) mới được cập nhật báo cáo gọi phụ huynh." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const { campaignId, items } = body as {
      campaignId: string;
      items: Array<{
        studentId: string;
        isCalled: boolean;
        contactTarget?: string;
        summary?: string;
      }>;
    };

    if (!campaignId || !Array.isArray(items)) {
      return NextResponse.json({ error: "Thiếu dữ liệu đợt gọi phụ huynh" }, { status: 400 });
    }

    await prisma.$transaction(
      items.map((it) =>
        prisma.parentCallLog.upsert({
          where: {
            campaignId_classId_studentId: {
              campaignId,
              classId,
              studentId: it.studentId,
            },
          },
          update: {
            isCalled: Boolean(it.isCalled),
            contactTarget: it.contactTarget || null,
            summary: it.summary || null,
            calledAt: it.isCalled ? new Date() : null,
            calledById: auth.user!.id,
          },
          create: {
            campaignId,
            classId,
            studentId: it.studentId,
            isCalled: Boolean(it.isCalled),
            contactTarget: it.contactTarget || null,
            summary: it.summary || null,
            calledAt: it.isCalled ? new Date() : null,
            calledById: auth.user!.id,
          },
        })
      )
    );

    return NextResponse.json({ ok: true, savedCount: items.length });
  } catch (err) {
    console.error("Save parent calls error:", err);
    return NextResponse.json({ error: "Không thể lưu lịch sử gọi phụ huynh" }, { status: 400 });
  }
}
