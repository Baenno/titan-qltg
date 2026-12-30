import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessClass } from "@/lib/scope";
import { parseTemplateStructure, computeScoreFromDetails } from "@/lib/exam-templates";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { id } = await context.params;
  if (!(await canAccessClass(auth.user.id, auth.user.role, id))) {
    return NextResponse.json({ error: "Không có quyền truy cập lớp này" }, { status: 403 });
  }

  const exams = await prisma.exam.findMany({
    where: { classId: id },
    include: {
      template: true,
      scores: {
        include: {
          student: { select: { id: true, studentCode: true, fullName: true } },
        },
      },
    },
    orderBy: { examDate: "desc" },
  });

  return NextResponse.json({ exams });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { id } = await context.params;
  if (!(await canAccessClass(auth.user.id, auth.user.role, id))) {
    return NextResponse.json({ error: "Không có quyền truy cập lớp này" }, { status: 403 });
  }

  try {
    const body = await req.json();

    if (body.action === "save_scores" && body.examId) {
      const exam = await prisma.exam.findUnique({
        where: { id: body.examId },
        include: { template: true },
      });
      if (!exam) return NextResponse.json({ error: "Không tìm thấy đợt kiểm tra" }, { status: 404 });

      const structure = exam.template ? parseTemplateStructure(exam.template.structureJson) : null;

      const scores: Array<{
        studentId: string;
        score: number | null;
        details?: Record<string, number | null>;
        isAbsent?: boolean;
        note?: string;
      }> = Array.isArray(body.scores) ? body.scores : [];

      await prisma.$transaction(
        scores.map((s) => {
          let finalScore: number | null = null;
          let detailsJson: string | null = null;

          if (!s.isAbsent) {
            if (structure && s.details) {
              const calc = computeScoreFromDetails(structure, s.details);
              finalScore = calc.hasAny ? calc.total : null;
              detailsJson = JSON.stringify(s.details);
            } else if (s.score !== null && s.score !== undefined && s.score !== ("" as unknown)) {
              finalScore = Number(s.score);
            }
          }

          return prisma.examScore.upsert({
            where: { examId_studentId: { examId: body.examId, studentId: s.studentId } },
            update: {
              score: finalScore,
              detailsJson,
              isAbsent: Boolean(s.isAbsent),
              note: s.note || null,
              recordedById: auth.user!.id,
            },
            create: {
              examId: body.examId,
              studentId: s.studentId,
              score: finalScore,
              detailsJson,
              isAbsent: Boolean(s.isAbsent),
              note: s.note || null,
              recordedById: auth.user!.id,
            },
          });
        })
      );
      return NextResponse.json({ ok: true });
    }

    // Tạo đợt kiểm tra mới (Thường xuyên hoặc Giữa kỳ / Cuối kỳ gắn biểu mẫu)
    const exam = await prisma.exam.create({
      data: {
        classId: id,
        title: String(body.title || "").trim(),
        examType: String(body.examType || "REGULAR"),
        templateId: body.templateId || null,
        examDate: body.examDate ? new Date(body.examDate) : new Date(),
        maxScore: Number(body.maxScore || 10),
        note: body.note || null,
      },
      include: { template: true },
    });
    return NextResponse.json({ exam });
  } catch (err) {
    console.error("Exam error:", err);
    return NextResponse.json({ error: "Không thể lưu bài kiểm tra/điểm" }, { status: 400 });
  }
}
