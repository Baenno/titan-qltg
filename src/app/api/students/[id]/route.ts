import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * Hồ sơ chi tiết 1 Học sinh cho Phòng Giáo vụ, Tổ Quản lý (và Trợ giảng xem HS lớp mình):
 * - Thông tin cá nhân & phụ huynh
 * - Thống kê & lịch sử điểm danh + BTVN theo từng lớp
 * - Bảng điểm kiểm tra, Điểm trung bình HS, Điểm trung bình lớp & Xếp hạng trong từng lớp
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  const student = await prisma.student.findUnique({
    where: { id },
    include: {
      enrollments: {
        include: {
          class: {
            include: {
              campus: { select: { name: true, code: true } },
              subject: { select: { name: true, code: true } },
              exams: {
                include: { scores: true },
                orderBy: { examDate: "desc" },
              },
              _count: { select: { students: { where: { status: "ACTIVE" } } } },
            },
          },
        },
      },
      attendances: {
        include: {
          session: {
            include: {
              class: { select: { id: true, classCode: true } },
              homeworks: { where: { studentId: id } },
            },
          },
        },
        orderBy: { session: { sessionDate: "desc" } },
        take: 100,
      },
    },
  });

  if (!student) {
    return NextResponse.json({ error: "Không tìm thấy học sinh" }, { status: 404 });
  }

  // Tổng hợp điểm danh tổng thể
  const attSummary = {
    total: student.attendances.length,
    present: 0,
    late: 0,
    totalLateMinutes: 0,
    absentExcused: 0,
    absentUnexcused: 0,
  };

  for (const a of student.attendances) {
    if (a.status === "PRESENT") attSummary.present++;
    else if (a.status === "LATE") {
      attSummary.late++;
      attSummary.totalLateMinutes += a.lateMinutes || 0;
    } else if (a.status === "ABSENT_EXCUSED") attSummary.absentExcused++;
    else attSummary.absentUnexcused++;
  }

  // Tính điểm trung bình & xếp hạng của học sinh trong TỪNG lớp đang ghi danh
  const classPerformance = student.enrollments.map((en) => {
    const cls = en.class;
    const exams = cls.exams;

    // Gom điểm theo từng học sinh trong lớp để tính xếp hạng
    const studentTotals = new Map<string, { sum: number; count: number }>();
    const myExamDetails: Array<{
      examId: string;
      title: string;
      examDate: string;
      score: number | null;
      maxScore: number;
      isAbsent: boolean;
      note: string | null;
      classAverage: number | null;
    }> = [];

    for (const ex of exams) {
      let exSum = 0;
      let exCount = 0;
      let myScoreObj = null;

      for (const sc of ex.scores) {
        if (sc.studentId === id) myScoreObj = sc;
        if (!sc.isAbsent && sc.score !== null) {
          exSum += sc.score;
          exCount++;
          const cur = studentTotals.get(sc.studentId) || { sum: 0, count: 0 };
          cur.sum += sc.score;
          cur.count++;
          studentTotals.set(sc.studentId, cur);
        }
      }

      myExamDetails.push({
        examId: ex.id,
        title: ex.title,
        examDate: ex.examDate.toISOString(),
        score: myScoreObj?.score ?? null,
        maxScore: ex.maxScore,
        isAbsent: myScoreObj?.isAbsent ?? false,
        note: myScoreObj?.note ?? null,
        classAverage: exCount > 0 ? Number((exSum / exCount).toFixed(2)) : null,
      });
    }

    // Tạo bảng xếp hạng dựa trên điểm trung bình của tất cả HS có điểm trong lớp
    const ranked = Array.from(studentTotals.entries())
      .map(([sid, val]) => ({
        studentId: sid,
        avg: val.sum / val.count,
      }))
      .sort((a, b) => b.avg - a.avg);

    const myIndex = ranked.findIndex((r) => r.studentId === id);
    const myAverage = myIndex >= 0 ? Number(ranked[myIndex].avg.toFixed(2)) : null;
    const classOverallAverage =
      ranked.length > 0
        ? Number((ranked.reduce((acc, r) => acc + r.avg, 0) / ranked.length).toFixed(2))
        : null;

    // Điểm danh riêng lớp này
    const clsAtts = student.attendances.filter((a) => a.session.classId === cls.id);
    const clsPresent = clsAtts.filter((a) => a.status === "PRESENT" || a.status === "LATE").length;

    return {
      classId: cls.id,
      classCode: cls.classCode,
      campusName: cls.campus.name,
      subjectName: cls.subject.name,
      enrollmentStatus: en.status,
      statusNote: en.statusNote,
      totalStudentsInClass: cls._count.students,
      attendanceRate: clsAtts.length > 0 ? Math.round((clsPresent / clsAtts.length) * 100) : null,
      totalSessionsRecorded: clsAtts.length,
      myAverage,
      classOverallAverage,
      rank: myIndex >= 0 ? myIndex + 1 : null,
      rankedTotal: ranked.length,
      exams: myExamDetails,
    };
  });

  const attendanceHistory = student.attendances.map((a) => ({
    id: a.id,
    date: a.session.sessionDate.toISOString(),
    classId: a.session.class.id,
    classCode: a.session.class.classCode,
    topic: a.session.topic,
    status: a.status,
    lateMinutes: a.lateMinutes,
    note: a.note,
    homeworkStatus: a.session.homeworks[0]?.status || null,
  }));

  return NextResponse.json({
    student: {
      id: student.id,
      studentCode: student.studentCode,
      fullName: student.fullName,
      gender: student.gender,
      dateOfBirth: student.dateOfBirth,
      schoolName: student.schoolName,
      contactName: student.contactName,
      contactPhone: student.contactPhone,
      secondaryPhone: student.secondaryPhone,
      email: student.email,
      currentGrade: student.currentGrade,
      status: student.status,
    },
    attSummary,
    classPerformance,
    attendanceHistory,
  });
}
