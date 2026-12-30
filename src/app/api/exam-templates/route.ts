import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DEFAULT_EXAM_TEMPLATES } from "@/lib/exam-templates";

async function ensureDefaultTemplates() {
  const count = await prisma.examTemplate.count();
  if (count === 0) {
    for (const t of DEFAULT_EXAM_TEMPLATES) {
      await prisma.examTemplate.upsert({
        where: { code: t.code },
        update: {},
        create: {
          code: t.code,
          name: t.name,
          description: t.description,
          structureJson: JSON.stringify(t.structure),
        },
      });
    }
  }
}

export async function GET() {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  await ensureDefaultTemplates();
  const templates = await prisma.examTemplate.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ templates });
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS", "MANAGEMENT_TEAM"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();

    // Giao đợt thi (Giữa kỳ / Cuối kỳ) gắn biểu mẫu cho hàng loạt lớp (toàn khối / chi nhánh / 1 lớp)
    if (body.action === "assign_exam") {
      const title = String(body.title || "").trim();
      const examType = String(body.examType || "FINAL"); // MIDTERM | FINAL | REGULAR
      const templateId = body.templateId ? String(body.templateId) : null;
      const examDate = body.examDate ? new Date(body.examDate) : new Date();
      const campusId = body.campusId ? String(body.campusId) : undefined;
      const grade = body.grade ? Number(body.grade) : undefined;
      const subjectId = body.subjectId ? String(body.subjectId) : undefined;
      const classId = body.classId ? String(body.classId) : undefined;

      if (!title) {
        return NextResponse.json({ error: "Vui lòng nhập tên đợt thi" }, { status: 400 });
      }

      const targetClasses = await prisma.class.findMany({
        where: {
          isActive: true,
          ...(classId ? { id: classId } : {}),
          ...(campusId ? { campusId } : {}),
          ...(grade ? { grade } : {}),
          ...(subjectId ? { subjectId } : {}),
        },
        select: { id: true },
      });

      if (targetClasses.length === 0) {
        return NextResponse.json({ error: "Không tìm thấy lớp nào phù hợp bộ lọc" }, { status: 400 });
      }

      await prisma.exam.createMany({
        data: targetClasses.map((c) => ({
          classId: c.id,
          title,
          examType,
          templateId,
          examDate,
          maxScore: 10,
        })),
      });

      return NextResponse.json({ ok: true, assignedClasses: targetClasses.length });
    }

    // Tạo biểu mẫu mới trong Kho Biểu mẫu
    const code = String(body.code || `MAU_${Date.now()}`).trim().toUpperCase();
    const name = String(body.name || "").trim();
    if (!name || !body.structure) {
      return NextResponse.json({ error: "Thiếu tên hoặc cấu trúc biểu mẫu" }, { status: 400 });
    }

    const template = await prisma.examTemplate.create({
      data: {
        code,
        name,
        description: body.description ? String(body.description).trim() : null,
        structureJson: JSON.stringify(body.structure),
      },
    });
    return NextResponse.json({ template });
  } catch (err) {
    console.error("Exam template error:", err);
    return NextResponse.json({ error: "Không thể xử lý biểu mẫu điểm thi" }, { status: 400 });
  }
}
