import {
  PrismaClient,
  Role,
  EnrollmentStatus,
  AttendanceStatus,
  HomeworkStatus,
  TaskPriority,
  TaskStatus,
  WarningLevel,
  SessionStatus,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  parseClassCode,
  parseTeachersField,
  parseDaysOfWeek,
  parseTimeRange,
} from "../src/lib/class-parser";

const prisma = new PrismaClient();

// Hàm random có seed cố định để dữ liệu mẫu đẹp và ổn định
let seedVal = 20261229;
function rand() {
  seedVal = (seedVal * 1664525 + 1013904223) % 4294967296;
  return seedVal / 4294967296;
}
function pick<T>(arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}

const LAST_NAMES = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương"];
const MID_NAMES_M = ["Minh", "Gia", "Quốc", "Hoàng", "Đức", "Anh", "Bảo", "Nhật", "Trọng", "Khánh", "Thành"];
const MID_NAMES_F = ["Ngọc", "Thùy", "Khả", "Phương", "Thanh", "Minh", "Bảo", "Thảo", "Khánh", "Quỳnh", "Gia"];
const FIRST_NAMES_M = ["Anh", "Huy", "Khang", "Phúc", "Nam", "Khoa", "Dũng", "Quân", "Long", "Đạt", "Tuấn", "Bách", "Trường"];
const FIRST_NAMES_F = ["Châu", "Hân", "Linh", "Nhi", "Vy", "Anh", "Trang", "Thư", "Ngân", "My", "Quỳnh", "Yến", "Tâm"];
const SCHOOLS = [
  "THPT Gia Định",
  "THPT Nguyễn Thượng Hiền",
  "THPT Bùi Thị Xuân",
  "THPT Lê Hồng Phong",
  "THPT Trần Phú",
  "THCS Nguyễn Du",
  "THCS Lê Quý Đôn",
  "THCS Gò Vấp",
  "THCS Colette",
  "THCS Võ Trường Toản",
];
const UNIVERSITIES = [
  "ĐH Sư Phạm TP.HCM",
  "ĐH Khoa học Tự nhiên TP.HCM",
  "ĐH Bách Khoa TP.HCM",
  "ĐH Kinh tế TP.HCM",
  "ĐH Ngoại thương CS2",
];
const MAJORS = ["Sư phạm Toán", "Toán ứng dụng", "Vật lý học", "Hóa học", "Ngôn ngữ Anh", "Khoa học Máy tính"];

function genPersonName(isMale: boolean) {
  return `${pick(LAST_NAMES)} ${pick(isMale ? MID_NAMES_M : MID_NAMES_F)} ${pick(isMale ? FIRST_NAMES_M : FIRST_NAMES_F)}`;
}

async function main() {
  console.log("=== Bắt đầu khởi tạo dữ liệu DEMO ngẫu nhiên cho TITAN EDUCATION ===");
  const hash = (pw: string) => bcrypt.hashSync(pw, 10);

  // 1. 5 Cơ sở
  const campusesData = [
    { code: "TSC", name: "Trụ sở chính", classPrefix: "", minGrade: 1, maxGrade: 9 },
    { code: "DBP", name: "Điện Biên Phủ", classPrefix: "", minGrade: 10, maxGrade: 12 },
    { code: "XH", name: "Xuân Hồng", classPrefix: "1", minGrade: 1, maxGrade: 12 },
    { code: "LDH", name: "Lê Đại Hành", classPrefix: "2", minGrade: 1, maxGrade: 12 },
    { code: "GV", name: "Gò Vấp", classPrefix: "3", minGrade: 1, maxGrade: 12 },
  ];
  const campusMap = new Map<string, string>();
  const campusIds: string[] = [];
  for (const c of campusesData) {
    const rec = await prisma.campus.upsert({
      where: { code: c.code },
      update: c,
      create: c,
    });
    campusMap.set(rec.code, rec.id);
    campusIds.push(rec.id);
  }

  // 2. 9 Môn học
  const subjectsData = [
    { code: "T", name: "Toán" },
    { code: "L", name: "Vật Lý" },
    { code: "H", name: "Hóa Học" },
    { code: "E", name: "Tiếng Anh" },
    { code: "IQ", name: "Toán Tư Duy" },
    { code: "KH", name: "Khoa Học Tự Nhiên" },
    { code: "V", name: "Ngữ Văn" },
    { code: "C", name: "Toán Chuyên (TSC)" },
    { code: "CHUYEN", name: "Toán Chuyên" },
  ];
  const subjectMap = new Map<string, string>();
  for (const s of subjectsData) {
    const rec = await prisma.subject.upsert({
      where: { code: s.code },
      update: { name: s.name },
      create: s,
    });
    subjectMap.set(rec.code, rec.id);
  }

  // 3. Tài khoản 4 vai trò (Demo sạch không dùng dữ liệu thật)
  const admin = await prisma.user.upsert({
    where: { email: "admin@qltg.vn" },
    update: {},
    create: {
      email: "admin@qltg.vn",
      passwordHash: hash("Admin@123"),
      fullName: "Quản trị viên TITAN",
      phone: "0900000001",
      role: Role.ADMIN,
      mustChangePassword: false,
    },
  });

  const academic = await prisma.user.upsert({
    where: { email: "giaovu@qltg.vn" },
    update: {},
    create: {
      email: "giaovu@qltg.vn",
      passwordHash: hash("Giaovu@123"),
      fullName: "Nguyễn Thị Lan (Phòng Giáo vụ)",
      phone: "0900000002",
      role: Role.ACADEMIC_AFFAIRS,
      mustChangePassword: false,
    },
  });

  const manager1 = await prisma.user.upsert({
    where: { email: "quanly@qltg.vn" },
    update: {},
    create: {
      email: "quanly@qltg.vn",
      passwordHash: hash("Quanly@123"),
      fullName: "Trần Minh Khoa (Tổ Quản lý)",
      phone: "0900000003",
      role: Role.MANAGEMENT_TEAM,
      mustChangePassword: false,
    },
  });

  const manager2 = await prisma.user.upsert({
    where: { email: "quanly.xh@qltg.vn" },
    update: {},
    create: {
      email: "quanly.xh@qltg.vn",
      passwordHash: hash("Quanly@123"),
      fullName: "Lê Hoàng Anh (Tổ QL Xuân Hồng)",
      phone: "0900000004",
      role: Role.MANAGEMENT_TEAM,
      mustChangePassword: false,
    },
  });

  // Phân cơ sở cho Tổ Quản lý
  await prisma.managerScope.deleteMany({ where: { managerId: { in: [manager1.id, manager2.id] } } });
  await prisma.managerScope.createMany({
    data: [
      { managerId: manager1.id, campusId: campusMap.get("DBP")! },
      { managerId: manager1.id, campusId: campusMap.get("GV")! },
      { managerId: manager1.id, campusId: campusMap.get("TSC")! },
      { managerId: manager2.id, campusId: campusMap.get("XH")! },
      { managerId: manager2.id, campusId: campusMap.get("LDH")! },
    ],
  });

  // 10 Trợ giảng mẫu ngẫu nhiên (giữ truong.ta@qltg.vn cho nút điền nhanh)
  const taDefs = [
    { email: "truong.ta@qltg.vn", fullName: "Nguyễn Quang Trường (Demo)", phone: "0901000001" },
    { email: "linh.ta@qltg.vn", fullName: "Trần Thùy Linh (Demo)", phone: "0901000002" },
    { email: "ta3@qltg.vn", fullName: "Phạm Gia Bảo", phone: "0901000003" },
    { email: "ta4@qltg.vn", fullName: "Lê Ngọc Thảo", phone: "0901000004" },
    { email: "ta5@qltg.vn", fullName: "Võ Nhật Minh", phone: "0901000005" },
    { email: "ta6@qltg.vn", fullName: "Đặng Phương Vy", phone: "0901000006" },
    { email: "ta7@qltg.vn", fullName: "Hoàng Quốc Đạt", phone: "0901000007" },
    { email: "ta8@qltg.vn", fullName: "Bùi Khánh Ngân", phone: "0901000008" },
  ];

  const tas = [];
  for (let i = 0; i < taDefs.length; i++) {
    const t = taDefs[i];
    const u = await prisma.user.upsert({
      where: { email: t.email },
      update: {},
      create: {
        email: t.email,
        passwordHash: hash("Trogiang@123"),
        fullName: t.fullName,
        phone: t.phone,
        role: Role.TA,
        mustChangePassword: false,
        birthYear: 2002 + (i % 4),
        university: pick(UNIVERSITIES),
        major: pick(MAJORS),
        permanentAddress: "TP. Hồ Chí Minh",
        temporaryAddress: "TP. Hồ Chí Minh",
      },
    });
    tas.push(u);
  }

  // 4. Tạo Học kỳ hiện tại (Tuần 1 bắt đầu cách đây 2 tuần để đang ở Tuần 3 đẹp mắt)
  const today = new Date();
  const week1Start = new Date(today);
  const diffMon = today.getDay() === 0 ? -6 : 1 - today.getDay();
  week1Start.setDate(today.getDate() + diffMon - 14);
  week1Start.setHours(0, 0, 0, 0);

  await prisma.academicTerm.deleteMany();
  await prisma.academicTerm.create({
    data: {
      name: "Học kỳ 1 (2026-2027)",
      week1StartDate: week1Start,
      totalWeeks: 20,
      isCurrent: true,
    },
  });

  // 5. Tạo 20 lớp học phủ đủ 5 cơ sở & đủ dạng mã lớp
  const classDefs = [
    { code: "T10A1", days: "2 - 4 - 6", time: "17:45 - 19:15", teachers: "Nguyễn Văn Hùng", taIdx: 0 },
    { code: "H10U7", days: "7 - CN", time: "08:00 - 09:30", teachers: "Lê Thị Mai", taIdx: 0 },
    { code: "3_6 CHUYÊN", days: "3 - 5", time: "17:45 - 19:15", teachers: "Trần Nhật Quang (3) - Đỗ Trường Giang (5)", taIdx: 0 },
    { code: "T11A5", days: "2 - 4 - 6", time: "17:45 - 19:15", teachers: "Võ Đức Thịnh", taIdx: 1 },
    { code: "T12D4", days: "3 - 5 - 7", time: "19:15 - 20:45", teachers: "Phạm Quốc Bảo", taIdx: 1 },
    { code: "10 CHUYÊN", days: "3 - 5", time: "17:30 - 19:30", teachers: "Trần Nhật Quang", taIdx: 1 },
    { code: "V12DF", days: "3 - 5", time: "18:00 - 19:30", teachers: "Nguyễn Thu Hà", taIdx: 2 },
    { code: "T9PCN4", days: "CN", time: "14:00 - 16:00", teachers: "Hoàng Minh Tuấn", taIdx: 2 },
    { code: "7C1", days: "3 - 5", time: "17:45 - 19:15", teachers: "Đỗ Trường Giang", taIdx: 2 },
    { code: "E9 CHUYÊN", days: "2 - 4", time: "17:45 - 19:15", teachers: "Lê Mỹ Duyên", taIdx: 3 },
    { code: "IQ3A6", days: "7", time: "08:30 - 10:00", teachers: "Phạm Thị Hồng", taIdx: 3 },
    { code: "IQ3A2.2", days: "CN", time: "09:00 - 10:30", teachers: "Phạm Thị Hồng", taIdx: 3 },
    { code: "1_6 CHUYÊN", days: "2 - 4", time: "17:45 - 19:15", teachers: "Nguyễn Văn Hùng", taIdx: 4 },
    { code: "1H11U7", days: "7", time: "15:00 - 17:00", teachers: "Lê Thị Mai", taIdx: 4 },
    { code: "1T8D", days: "3 - 5", time: "17:45 - 19:15", teachers: "Võ Đức Thịnh", taIdx: 4 },
    { code: "2_6 CHUYÊN", days: "3 - 5", time: "17:45 - 19:15", teachers: "Trần Nhật Quang", taIdx: 5 },
    { code: "2KH9A", days: "2 - 4", time: "17:45 - 19:15", teachers: "Ngô Thành Công", taIdx: 5 },
    { code: "2H11A", days: "2 - 4 - 6", time: "19:15 - 20:45", teachers: "Lê Thị Mai", taIdx: 6 },
    { code: "3_9 CHUYÊN", days: "2 - 4", time: "17:45 - 19:15", teachers: "Đỗ Trường Giang", taIdx: 6 },
    { code: "3E9B", days: "3 - 5", time: "18:00 - 19:30", teachers: "Lê Mỹ Duyên", taIdx: 7 },
  ];

  const createdClasses: Array<{ id: string; code: string; grade: number; taId: string; scheduleDays: number[] }> = [];

  for (const cd of classDefs) {
    const parsed = parseClassCode(cd.code);
    const scheduleDays = parseDaysOfWeek(cd.days);
    const { startTime, endTime } = parseTimeRange(cd.time);
    const campusId = campusMap.get(parsed.campusCode) || campusMap.get("TSC")!;
    const subjectId = subjectMap.get(parsed.subjectCode) || subjectMap.get("T")!;

    const cls = await prisma.class.upsert({
      where: { classCode: parsed.rawCode },
      update: { daysOfWeek: cd.days, scheduleDays, startTime, endTime, timeRange: cd.time, rawTeachers: cd.teachers },
      create: {
        classCode: parsed.rawCode,
        campusId,
        subjectId,
        grade: parsed.grade,
        shiftCode: parsed.shiftCode,
        sectionNo: parsed.sectionNo,
        isSpecialized: parsed.isSpecialized,
        daysOfWeek: cd.days,
        scheduleDays,
        startTime,
        endTime,
        timeRange: cd.time,
        rawTeachers: cd.teachers,
      },
    });

    const parsedTeachers = parseTeachersField(cd.teachers);
    for (const pt of parsedTeachers) {
      const teacher = await prisma.teacher.upsert({
        where: { fullName: pt.fullName },
        update: {},
        create: { fullName: pt.fullName },
      });
      await prisma.classTeacher.upsert({
        where: { classId_teacherId_dayLabel: { classId: cls.id, teacherId: teacher.id, dayLabel: pt.dayLabel || "" } },
        update: {},
        create: { classId: cls.id, teacherId: teacher.id, dayLabel: pt.dayLabel || "" },
      });
    }

    const ta = tas[cd.taIdx % tas.length];
    await prisma.classTA.upsert({
      where: { classId_taId: { classId: cls.id, taId: ta.id } },
      update: {},
      create: { classId: cls.id, taId: ta.id },
    });

    createdClasses.push({ id: cls.id, code: cls.classCode, grade: cls.grade, taId: ta.id, scheduleDays });
  }

  // 6. Tạo 100 Học sinh mẫu ngẫu nhiên (nhiều HS học 2-3 lớp cùng cấp lớp!)
  const classesByGrade = new Map<number, typeof createdClasses>();
  for (const c of createdClasses) {
    const arr = classesByGrade.get(c.grade) || [];
    arr.push(c);
    classesByGrade.set(c.grade, arr);
  }
  const availableGrades = Array.from(classesByGrade.keys());

  const studentIdsByClass = new Map<string, string[]>();

  for (let i = 1; i <= 100; i++) {
    const isMale = rand() > 0.48;
    const grade = availableGrades[i % availableGrades.length];
    const studentCode = `0908${String(200000 + i)}`;
    const fullName = genPersonName(isMale);
    const parentName = genPersonName(!isMale);

    const st = await prisma.student.upsert({
      where: { studentCode },
      update: { fullName, currentGrade: grade },
      create: {
        studentCode,
        fullName,
        gender: isMale ? "Nam" : "Nữ",
        dateOfBirth: `${String(1 + Math.floor(rand() * 28)).padStart(2, "0")}/${String(1 + Math.floor(rand() * 12)).padStart(2, "0")}/${2026 - grade - 6}`,
        schoolName: pick(SCHOOLS),
        contactName: parentName,
        contactPhone: `09${String(10000000 + i * 137).slice(0, 8)}`,
        secondaryPhone: rand() > 0.5 ? `03${String(40000000 + i * 251).slice(0, 8)} (${isMale ? "ba" : "mẹ"})` : null,
        email: `phuhuynh.${i}@demo.titan.edu.vn`,
        currentGrade: grade,
        status: EnrollmentStatus.ACTIVE,
      },
    });

    const sameGradeClasses = classesByGrade.get(grade) || [];
    // Mỗi HS đăng ký 1 đến 2 lớp cùng khối
    const enrollCount = Math.min(sameGradeClasses.length, rand() > 0.45 ? 2 : 1);
    const chosen = sameGradeClasses.slice(0, enrollCount);

    for (const c of chosen) {
      const enStatus =
        i % 25 === 0
          ? EnrollmentStatus.PAUSED
          : i % 37 === 0
          ? EnrollmentStatus.DROPPED
          : EnrollmentStatus.ACTIVE;

      await prisma.classStudent.upsert({
        where: { classId_studentId: { classId: c.id, studentId: st.id } },
        update: {},
        create: {
          classId: c.id,
          studentId: st.id,
          status: enStatus,
          statusNote: enStatus === "PAUSED" ? "Bảo lưu 1 tháng do bận thi HSG" : enStatus === "DROPPED" ? "Chuyển nơi ở" : null,
        },
      });

      if (enStatus === EnrollmentStatus.ACTIVE) {
        const list = studentIdsByClass.get(c.id) || [];
        list.push(st.id);
        studentIdsByClass.set(c.id, list);
      }
    }
  }

  // 7. Tạo dữ liệu Điểm danh, BTVN (3 buổi gần đây) và 2 Bài kiểm tra (có điểm & xếp hạng!) cho 8 lớp đầu
  for (const cls of createdClasses.slice(0, 8)) {
    const sIds = studentIdsByClass.get(cls.id) || [];
    if (sIds.length === 0) continue;

    // 3 buổi điểm danh
    const existingSess = await prisma.classSession.count({ where: { classId: cls.id } });
    if (existingSess === 0) {
      for (let b = 1; b <= 3; b++) {
        const dt = new Date(today.getTime() - b * 3 * 24 * 3600 * 1000);
        dt.setHours(17, 45, 0, 0);
        const sess = await prisma.classSession.create({
          data: {
            classId: cls.id,
            sessionDate: dt,
            taId: cls.taId,
            status: SessionStatus.COMPLETED,
            topic: `Chuyên đề buổi ${4 - b} & Luyện tập tại lớp`,
          },
        });

        for (const sid of sIds) {
          const r = rand();
          const attStatus: AttendanceStatus =
            r < 0.78 ? "PRESENT" : r < 0.89 ? "LATE" : r < 0.95 ? "ABSENT_EXCUSED" : "ABSENT_UNEXCUSED";
          const hwStatus: HomeworkStatus = r < 0.75 ? "COMPLETED" : r < 0.92 ? "INCOMPLETE" : "NOT_DONE";

          await prisma.attendance.create({
            data: {
              sessionId: sess.id,
              studentId: sid,
              status: attStatus,
              lateMinutes: attStatus === "LATE" ? pick([5, 10, 15, 20]) : null,
              note: attStatus === "ABSENT_EXCUSED" ? "Phụ huynh xin phép" : null,
              recordedById: cls.taId,
            },
          });
          await prisma.homeworkRecord.create({
            data: {
              sessionId: sess.id,
              studentId: sid,
              status: hwStatus,
              recordedById: cls.taId,
            },
          });
        }
      }
    }

    // 2 Bài kiểm tra có điểm số để tính ĐTB & Xếp hạng lớp
    const existingExams = await prisma.exam.count({ where: { classId: cls.id } });
    if (existingExams === 0) {
      const examTitles = ["Kiểm tra định kỳ số 1", "Kiểm tra giữa học kỳ"];
      for (let eIdx = 0; eIdx < examTitles.length; eIdx++) {
        const ex = await prisma.exam.create({
          data: {
            classId: cls.id,
            title: examTitles[eIdx],
            examDate: new Date(today.getTime() - (2 - eIdx) * 10 * 24 * 3600 * 1000),
            maxScore: 10,
          },
        });
        for (const sid of sIds) {
          const isAbsent = rand() < 0.06;
          const score = isAbsent ? null : Math.round((5 + rand() * 5) * 4) / 4; // 5.0 -> 10.0 bước 0.25
          await prisma.examScore.create({
            data: {
              examId: ex.id,
              studentId: sid,
              score,
              isAbsent,
              recordedById: cls.taId,
            },
          });
        }
      }
    }
  }

  // 8. Lịch họp định kỳ 2 tuần/lần (2 kỳ quá khứ có dữ liệu báo cáo + 1 kỳ hôm nay PIN 2468 + 1 kỳ sắp tới)
  const existingMeetings = await prisma.meeting.count();
  if (existingMeetings === 0) {
    const offsets = [-28, -14, 0, 14];
    for (let i = 0; i < offsets.length; i++) {
      const dt = new Date(today.getTime() + offsets[i] * 24 * 3600 * 1000);
      const m = await prisma.meeting.create({
        data: {
          title: `Họp Trợ giảng định kỳ (Kỳ ${i + 1})`,
          meetingDate: dt,
          startTime: "09:00",
          endTime: "10:30",
          pinCode: i === 2 ? "2468" : String(1000 + i * 1111),
          isRecurring: true,
          recurrenceWeeks: 2,
          createdById: academic.id,
          notes: "Tổng kết chuyên cần, BTVN và kế hoạch giảng dạy 2 tuần tới.",
        },
      });

      if (offsets[i] < 0) {
        for (const ta of tas) {
          const r = rand();
          const st: AttendanceStatus =
            r < 0.72 ? "PRESENT" : r < 0.86 ? "LATE" : r < 0.94 ? "ABSENT_EXCUSED" : "ABSENT_UNEXCUSED";
          await prisma.meetingAttendance.create({
            data: {
              meetingId: m.id,
              userId: ta.id,
              campusId: pick(campusIds),
              status: st,
              lateMinutes: st === "LATE" ? pick([10, 15]) : null,
              checkedInAt: st === "PRESENT" || st === "LATE" ? dt : null,
              recordedById: manager1.id,
            },
          });
        }
      }
    }
  }

  // 9. Thông báo chung từ Phòng Giáo vụ + Nhiệm vụ & Cảnh báo mẫu + Lịch nghỉ lễ
  const annCount = await prisma.announcement.count();
  if (annCount === 0) {
    await prisma.announcement.create({
      data: {
        title: "Thông báo lịch họp định kỳ & quy định điểm danh học kỳ mới",
        content:
          "Chào toàn thể Trợ giảng TITAN EDUCATION,\n\n1. Từ tuần này, mọi lớp học thực hiện điểm danh và chấm BTVN trực tiếp trên hệ thống theo từng tuần học.\n2. Lịch họp định kỳ diễn ra cách 2 tuần 1 lần (mã PIN kỳ hôm nay là 2468). Các bạn có thể tham dự và điểm danh tại cơ sở thuận tiện nhất.\n\nTrân trọng,\nPhòng Giáo vụ.",
        priority: "IMPORTANT",
        createdById: academic.id,
      },
    });
  }

  const taskCount = await prisma.task.count();
  if (taskCount === 0) {
    const overdue = await prisma.task.create({
      data: {
        title: "Hoàn tất nhập điểm kiểm tra giữa kỳ lớp T10A1",
        description: "Kiểm tra lại các em vắng thi và cập nhật nhận xét chi tiết.",
        classId: createdClasses[0].id,
        assigneeId: tas[0].id,
        creatorId: manager1.id,
        dueAt: new Date(today.getTime() - 24 * 3600 * 1000),
        priority: TaskPriority.HIGH,
        status: TaskStatus.OVERDUE,
        remindedCount: 1,
        lastRemindedAt: new Date(),
      },
    });

    await prisma.task.create({
      data: {
        title: "Nhắn phụ huynh các em thiếu BTVN tuần này lớp 3_6 CHUYÊN",
        classId: createdClasses[2].id,
        assigneeId: tas[0].id,
        creatorId: academic.id,
        dueAt: new Date(today.getTime() + 48 * 3600 * 1000),
        priority: TaskPriority.MEDIUM,
        status: TaskStatus.PENDING,
      },
    });

    await prisma.task.create({
      data: {
        title: "Tổng hợp chuyên cần tháng lớp T11A5",
        classId: createdClasses[3].id,
        assigneeId: tas[1].id,
        creatorId: manager1.id,
        dueAt: new Date(today.getTime() - 2 * 24 * 3600 * 1000),
        priority: TaskPriority.MEDIUM,
        status: TaskStatus.DONE,
        completedAt: new Date(today.getTime() - 24 * 3600 * 1000),
        completionNote: "Đã hoàn tất và gửi Tổ Quản lý.",
      },
    });

    await prisma.warning.create({
      data: {
        targetUserId: tas[0].id,
        issuedById: manager1.id,
        taskId: overdue.id,
        classId: createdClasses[0].id,
        level: WarningLevel.WARNING,
        title: "Cảnh báo trễ hạn: Nhập điểm giữa kỳ lớp T10A1",
        message: "Nhiệm vụ nhập điểm giữa kỳ lớp T10A1 đã quá hạn. Vui lòng hoàn tất trong ngày hôm nay.",
        emailSent: true,
      },
    });
  }

  const holidayCount = await prisma.holiday.count();
  if (holidayCount === 0) {
    await prisma.holiday.create({
      data: {
        title: "Nghỉ Tết Dương lịch 2027",
        startDate: new Date("2027-01-01"),
        endDate: new Date("2027-01-01"),
        note: "Áp dụng toàn bộ 5 cơ sở TITAN EDUCATION",
      },
    });
  }

  console.log("=== Hoàn tất khởi tạo dữ liệu DEMO ngẫu nhiên cho TITAN EDUCATION! ===");
}

main()
  .catch((e) => {
    console.error("Seed demo error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
