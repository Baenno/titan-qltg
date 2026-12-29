import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const holidays = await prisma.holiday.findMany({
    include: { campus: { select: { id: true, name: true, code: true } } },
    orderBy: { startDate: "desc" },
  });
  return NextResponse.json({ holidays });
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS", "MANAGEMENT_TEAM"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const holiday = await prisma.holiday.create({
      data: {
        title: String(body.title || "").trim(),
        startDate: new Date(body.startDate),
        endDate: new Date(body.endDate || body.startDate),
        campusId: body.campusId || null,
        note: body.note || null,
      },
    });
    return NextResponse.json({ holiday });
  } catch (err) {
    console.error("Holiday create error:", err);
    return NextResponse.json({ error: "Không thể tạo lịch nghỉ" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Thiếu ID" }, { status: 400 });
  await prisma.holiday.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
