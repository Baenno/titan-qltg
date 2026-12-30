import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessClass } from "@/lib/scope";
import {
  parseTemplateStructure,
  computeSectionMax,
  computeScoreFromDetails,
} from "@/lib/exam-templates";

/**
 * Tải file Excel Bảng điểm đúng mẫu TITAN EDUCATION (tự điền Tên lớp, Giáo viên, Trợ giảng, STT, Mã HS, Họ tên HS)
 */
export async function GET(
  req: Request,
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

  const { searchParams } = new URL(req.url);
  const examId = searchParams.get("examId");
  const sortMode = searchParams.get("sort") || "default"; // default | score_desc

  if (!examId) return NextResponse.json({ error: "Thiếu examId" }, { status: 400 });

  const [cls, exam] = await Promise.all([
    prisma.class.findUnique({
      where: { id: classId },
      include: {
        teachers: { include: { teacher: { select: { fullName: true } } } },
        tas: { include: { ta: { select: { fullName: true } } } },
        students: {
          where: { status: "ACTIVE" },
          include: { student: { select: { id: true, studentCode: true, fullName: true } } },
          orderBy: { student: { fullName: "asc" } },
        },
      },
    }),
    prisma.exam.findUnique({
      where: { id: examId },
      include: { template: true, scores: true },
    }),
  ]);

  if (!cls || !exam) {
    return NextResponse.json({ error: "Không tìm thấy lớp hoặc đợt kiểm tra" }, { status: 404 });
  }

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("BangDiem");

  const teacherNames =
    cls.teachers.map((t) => t.teacher.fullName).join(" - ") || cls.rawTeachers || "";
  const taNames = cls.tas.map((t) => t.ta.fullName).join(" - ") || "";
  const templateCode = exam.template?.code || "REGULAR";

  // Header TITAN EDUCATION giống mẫu ảnh
  ws.addRow(["TITAN EDUCATION", "", `BẢNG ĐIỂM CHI TIẾT — ${exam.title.toUpperCase()}`]);
  ws.addRow(["Lớp:", cls.classCode, `Mã mẫu: ${templateCode}`]);
  ws.addRow(["Giáo viên:", teacherNames]);
  ws.addRow(["Trợ giảng:", taNames]);
  ws.getRow(1).font = { bold: true, size: 12 };
  ws.getRow(2).font = { bold: true };

  const scoreMap = new Map(exam.scores.map((s) => [s.studentId, s]));

  // Chuẩn bị danh sách học sinh + sort
  let rows = cls.students.map((en) => {
    const sc = scoreMap.get(en.student.id);
    let details: Record<string, number | null> = {};
    if (sc?.detailsJson) {
      try {
        details = JSON.parse(sc.detailsJson);
      } catch {
        details = {};
      }
    }
    return {
      studentCode: en.student.studentCode,
      fullName: en.student.fullName,
      score: sc?.score ?? null,
      isAbsent: sc?.isAbsent ?? false,
      note: sc?.note || "",
      details,
    };
  });

  if (sortMode === "score_desc") {
    rows = rows.sort((a, b) => {
      const aHas = !a.isAbsent && a.score !== null;
      const bHas = !b.isAbsent && b.score !== null;
      if (aHas && !bHas) return -1;
      if (!aHas && bHas) return 1;
      if (aHas && bHas) return (b.score ?? 0) - (a.score ?? 0);
      return a.fullName.localeCompare(b.fullName, "vi");
    });
  }

  if (!exam.template) {
    // Bảng điểm thường xuyên (1 cột điểm)
    ws.addRow(["STT", "Mã HS", "Họ tên HS", "Điểm (/10)", "Vắng thi (X)", "Nhận xét"]);
    ws.getRow(5).font = { bold: true };
    let sum = 0;
    let cnt = 0;
    rows.forEach((r, idx) => {
      if (!r.isAbsent && r.score !== null) {
        sum += r.score;
        cnt++;
      }
      ws.addRow([
        idx + 1,
        r.studentCode,
        r.fullName,
        r.isAbsent ? "" : r.score ?? "",
        r.isAbsent ? "X" : "",
        r.note,
      ]);
    });
    ws.addRow(["", "", "TBC", cnt > 0 ? Number((sum / cnt).toFixed(2)) : 0, "", ""]);
    ws.getRow(ws.rowCount).font = { bold: true };
  } else {
    // Bảng điểm chi tiết theo mẫu (Mẫu 1 / 2 / 3 / 4)
    const structure = parseTemplateStructure(exam.template.structureJson);
    const allQuestions = structure.sections.flatMap((s) => s.questions);
    const multiSection = structure.sections.length > 1;

    const headerRow = [
      "STT",
      "Mã HS",
      "Họ tên HS",
      "Vắng (X)",
      "Tổng điểm",
      ...(multiSection ? structure.sections.map((s) => s.summaryLabel) : []),
      ...allQuestions.map((q) => q.label),
    ];
    const maxRow = [
      "",
      "",
      "Điểm tối đa",
      "",
      structure.maxScore,
      ...(multiSection ? structure.sections.map((s) => computeSectionMax(s)) : []),
      ...allQuestions.map((q) => q.maxScore),
    ];

    ws.addRow(headerRow);
    ws.addRow(maxRow);
    ws.getRow(5).font = { bold: true };
    ws.getRow(6).font = { bold: true };

    let validCount = 0;
    let totalSum = 0;
    const secSums: Record<string, number> = {};
    const qSums: Record<string, number> = {};

    rows.forEach((r, idx) => {
      const calc = computeScoreFromDetails(structure, r.details);
      const hasScore = !r.isAbsent && (calc.hasAny || r.score !== null);
      const finalTotal = calc.hasAny ? calc.total : r.score ?? 0;

      if (hasScore) {
        validCount++;
        totalSum += finalTotal;
        for (const s of structure.sections) {
          secSums[s.key] = (secSums[s.key] || 0) + (calc.bySection[s.key] || 0);
        }
        for (const q of allQuestions) {
          qSums[q.key] = (qSums[q.key] || 0) + Number(r.details[q.key] || 0);
        }
      }

      ws.addRow([
        idx + 1,
        r.studentCode,
        r.fullName,
        r.isAbsent ? "X" : "",
        hasScore ? finalTotal : "",
        ...(multiSection
          ? structure.sections.map((s) => (hasScore ? calc.bySection[s.key] || 0 : ""))
          : []),
        ...allQuestions.map((q) => (hasScore ? r.details[q.key] ?? "" : "")),
      ]);
    });

    // Dòng TBC & TỶ LỆ (%)
    const tbcRow = [
      "",
      "",
      "TBC",
      "",
      validCount > 0 ? Number((totalSum / validCount).toFixed(2)) : 0,
      ...(multiSection
        ? structure.sections.map((s) =>
            validCount > 0 ? Number(((secSums[s.key] || 0) / validCount).toFixed(2)) : 0
          )
        : []),
      ...allQuestions.map((q) =>
        validCount > 0 ? Number(((qSums[q.key] || 0) / validCount).toFixed(2)) : 0
      ),
    ];
    const pctRow = [
      "",
      "",
      "TỶ LỆ (%)",
      "",
      "",
      ...(multiSection
        ? structure.sections.map((s) => {
            const m = computeSectionMax(s);
            const avg = validCount > 0 ? (secSums[s.key] || 0) / validCount : 0;
            return m > 0 ? `${Math.round((avg / m) * 100)}%` : "0%";
          })
        : []),
      ...allQuestions.map((q) => {
        const avg = validCount > 0 ? (qSums[q.key] || 0) / validCount : 0;
        return q.maxScore > 0 ? `${Math.round((avg / q.maxScore) * 100)}%` : "0%";
      }),
    ];

    ws.addRow(tbcRow);
    ws.getRow(ws.rowCount).font = { bold: true };
    ws.addRow(pctRow);
    ws.getRow(ws.rowCount).font = { bold: true };
  }

  const buf = await wb.xlsx.writeBuffer();
  const safeCode = cls.classCode.replace(/[^a-zA-Z0-9_-]/g, "_");
  return new NextResponse(buf as ArrayBuffer, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="BangDiem_${safeCode}_${templateCode}.xlsx"`,
    },
  });
}

/**
 * Upload bảng điểm Excel ngược lên (kiểm tra chặt đúng Mã mẫu & khớp Mã HS)
 */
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
    return NextResponse.json({ error: "Không có quyền tải bảng điểm lớp này" }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const examId = String(formData.get("examId") || "");
    if (!file || !examId) {
      return NextResponse.json({ error: "Thiếu file Excel hoặc đợt kiểm tra" }, { status: 400 });
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      include: { template: true },
    });
    if (!exam || exam.classId !== classId) {
      return NextResponse.json({ error: "Không tìm thấy đợt kiểm tra thuộc lớp này" }, { status: 404 });
    }

    const enrollments = await prisma.classStudent.findMany({
      where: { classId },
      include: { student: { select: { id: true, studentCode: true } } },
    });
    const studentByCode = new Map(
      enrollments.map((e) => [e.student.studentCode.trim().toUpperCase(), e.student.id])
    );

    const buffer = Buffer.from(await file.arrayBuffer());
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ExcelJS.Buffer);
    const ws = wb.worksheets[0];
    if (!ws) return NextResponse.json({ error: "File Excel trống" }, { status: 400 });

    const expectedCode = exam.template?.code || "REGULAR";
    // Kiểm tra mã mẫu ở dòng 2 cột 3 (nếu file có ghi "Mã mẫu:")
    const row2Col3 = String(ws.getRow(2).getCell(3).value || "").trim();
    if (row2Col3.includes("Mã mẫu:")) {
      const fileCode = row2Col3.replace("Mã mẫu:", "").trim();
      if (fileCode !== expectedCode) {
        return NextResponse.json(
          {
            error: `Sai biểu mẫu! Đợt thi này yêu cầu mẫu "${expectedCode}", nhưng file bạn tải lên là mẫu "${fileCode}".`,
          },
          { status: 400 }
        );
      }
    }

    // Tìm dòng header có cột "Mã HS"
    let headerRowNum = -1;
    let headers: string[] = [];
    for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
      const vals: string[] = [];
      ws.getRow(r).eachCell({ includeEmpty: true }, (cell, col) => {
        vals[col - 1] = String(cell.value || "").trim();
      });
      if (vals.some((v) => v.toLowerCase().includes("mã hs") || v.toLowerCase() === "ma hs")) {
        headerRowNum = r;
        headers = vals;
        break;
      }
    }

    if (headerRowNum === -1) {
      return NextResponse.json(
        { error: "File Excel bắt buộc phải có cột 'Mã HS' đúng theo biểu mẫu tải xuống!" },
        { status: 400 }
      );
    }

    const colCode = headers.findIndex(
      (h) => h.toLowerCase().includes("mã hs") || h.toLowerCase() === "ma hs"
    );
    const colAbsent = headers.findIndex((h) => h.toLowerCase().includes("vắng"));
    const colScore = headers.findIndex(
      (h) => h.toLowerCase().includes("điểm") && !h.toLowerCase().includes("tối đa")
    );
    const colNote = headers.findIndex((h) => h.toLowerCase().includes("nhận xét"));

    const structure = exam.template ? parseTemplateStructure(exam.template.structureJson) : null;
    const allQuestions = structure ? structure.sections.flatMap((s) => s.questions) : [];

    // Map vị trí cột của từng câu hỏi trong biểu mẫu
    const qColMap = new Map<string, number>();
    if (structure) {
      for (const q of allQuestions) {
        const idx = headers.findIndex((h) => h.toLowerCase() === q.label.toLowerCase());
        if (idx !== -1) qColMap.set(q.key, idx);
      }
      if (qColMap.size === 0) {
        return NextResponse.json(
          { error: `File Excel không khớp các cột câu hỏi của mẫu ${expectedCode}. Vui lòng tải mẫu chuẩn về nhập!` },
          { status: 400 }
        );
      }
    }

    const ops = [];
    let updatedCount = 0;

    for (let r = headerRowNum + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const rawCode = String(row.getCell(colCode + 1).value || "").trim().toUpperCase();
      if (!rawCode) continue;
      const studentId = studentByCode.get(rawCode);
      if (!studentId) continue;

      const absentVal = colAbsent >= 0 ? String(row.getCell(colAbsent + 1).value || "").trim() : "";
      const isAbsent = absentVal.toUpperCase() === "X" || absentVal.toLowerCase() === "vắng";

      if (structure) {
        const details: Record<string, number | null> = {};
        for (const [qKey, cIdx] of qColMap.entries()) {
          const v = row.getCell(cIdx + 1).value;
          if (v !== null && v !== undefined && String(v).trim() !== "") {
            const num = Number(String(v).replace(",", "."));
            details[qKey] = Number.isNaN(num) ? null : num;
          } else {
            details[qKey] = null;
          }
        }
        const calc = computeScoreFromDetails(structure, details);
        const finalScore = isAbsent ? null : calc.hasAny ? calc.total : null;

        ops.push(
          prisma.examScore.upsert({
            where: { examId_studentId: { examId, studentId } },
            update: {
              score: finalScore,
              detailsJson: JSON.stringify(details),
              isAbsent,
              recordedById: auth.user.id,
            },
            create: {
              examId,
              studentId,
              score: finalScore,
              detailsJson: JSON.stringify(details),
              isAbsent,
              recordedById: auth.user.id,
            },
          })
        );
      } else {
        const rawScore = colScore >= 0 ? row.getCell(colScore + 1).value : null;
        const parsedScore =
          rawScore !== null && rawScore !== undefined && String(rawScore).trim() !== ""
            ? Number(String(rawScore).replace(",", "."))
            : null;
        const note = colNote >= 0 ? String(row.getCell(colNote + 1).value || "").trim() : null;

        ops.push(
          prisma.examScore.upsert({
            where: { examId_studentId: { examId, studentId } },
            update: {
              score: isAbsent ? null : parsedScore !== null && !Number.isNaN(parsedScore) ? parsedScore : null,
              isAbsent,
              note,
              recordedById: auth.user.id,
            },
            create: {
              examId,
              studentId,
              score: isAbsent ? null : parsedScore !== null && !Number.isNaN(parsedScore) ? parsedScore : null,
              isAbsent,
              note,
              recordedById: auth.user.id,
            },
          })
        );
      }
      updatedCount++;
    }

    if (ops.length > 0) {
      await prisma.$transaction(ops);
    }

    return NextResponse.json({ ok: true, updatedCount });
  } catch (err) {
    console.error("Upload exam excel error:", err);
    return NextResponse.json({ error: "Lỗi đọc file bảng điểm Excel" }, { status: 400 });
  }
}
