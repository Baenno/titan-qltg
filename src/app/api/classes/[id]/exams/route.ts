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
  const { id } = await context.params;
  if (!(await canAccessClass(auth.user.id, auth.user.role, id))) {
    return NextResponse.json({ error: "Không có quyền truy cập lớp này" }, { status: 403 });
  }

  const exams = await prisma.exam.findMany({
    where: { classId: id },
    include: {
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

    // Lưu bảng điểm cho 1 bài kiểm tra đã có
    if (body.action === "save_scores" && body.examId) {
      const scores: Array<{
        studentId: string;
        score: number | null;
        isAbsent?: boolean;
        note?: string;
      }> = Array.isArray(body.scores) ? body.scores : [];

      await prisma.$transaction(
        scores.map((s) =>
          prisma.examScore.upsert({
            where: { examId_studentId: { examId: body.examId, studentId: s.studentId } },
            update: {
              score: s.isAbsent ? null : s.score !== null && s.score !== ("" as unknown) ? Number(s.score) : null,
              isAbsent: Boolean(s.isAbsent),
              note: s.note || null,
              recordedById: auth.user!.id,
            },
            create: {
              examId: body.examId,
              studentId: s.studentId,
              score: s.isAbsent ? null : s.score !== null && s.score !== ("" as unknown) ? Number(s.score) : null,
              isAbsent: Boolean(s.isAbsent),
              note: s.note || null,
              recordedById: auth.user!.id,
            },
          })
        )
      );
      return NextResponse.json({ ok: true });
    }

    // Tạo bài kiểm tra mới
    const exam = await prisma.exam.create({
      data: {
        classId: id,
        title: String(body.title || "").trim(),
        examDate: body.examDate ? new Date(body.examDate) : new Date(),
        maxScore: Number(body.maxScore || 10),
        note: body.note || null,
      },
    });
    return NextResponse.json({ exam });
  } catch (err) {
    console.error("Exam error:", err);
    return NextResponse.json({ error: "Không thể lưu bài kiểm tra/điểm" }, { status: 400 });
  }
}
