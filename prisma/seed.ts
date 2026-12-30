import { PrismaClient, Role, EnrollmentStatus, AttendanceStatus, HomeworkStatus, TaskPriority, TaskStatus, WarningLevel } from "@prisma/client";
import bcrypt from "bcryptjs";
import { parseClassCode, parseTeachersField } from "../src/lib/class-parser";

const prisma = new PrismaClient();

async function main() {
  console.log("Bắt đầu khởi tạo dữ liệu mẫu Web-QLTG...");

  // 1. Tạo 5 cơ sở mặc định
  const campusesData = [
    { code: "TSC", name: "Trụ sở chính", classPrefix: "", minGrade: 1, maxGrade: 9 },
    { code: "DBP", name: "Điện Biên Phủ", classPrefix: "", minGrade: 10, maxGrade: 12 },
    { code: "XH", name: "Xuân Hồng", classPrefix: "1", minGrade: 1, maxGrade: 12 },
    { code: "LDH", name: "Lê Đại Hành", classPrefix: "2", minGrade: 1, maxGrade: 12 },
    { code: "GV", name: "Gò Vấp", classPrefix: "3", minGrade: 1, maxGrade: 12 },
  ];

  const campusMap = new Map<string, string>();
  for (const c of campusesData) {
    const rec = await prisma.campus.upsert({
      where: { code: c.code },
      update: { name: c.name, classPrefix: c.classPrefix, minGrade: c.minGrade, maxGrade: c.maxGrade },
      create: c,
    });
    campusMap.set(rec.code, rec.id);
  }

  // 2. Tạo danh mục môn học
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

  // 3. Tạo tài khoản 4 vai trò
  const hash = (pw: string) => bcrypt.hashSync(pw, 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@qltg.vn" },
    update: {},
    create: {
      email: "admin@qltg.vn",
      passwordHash: hash("Admin@123"),
      fullName: "Quản trị viên Hệ thống",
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
      fullName: "Nguyễn Thị Hồng (Phòng Giáo vụ)",
      phone: "0900000002",
      role: Role.ACADEMIC_AFFAIRS,
      mustChangePassword: false,
    },
  });

  const manager = await prisma.user.upsert({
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

  const ta1 = await prisma.user.upsert({
    where: { email: "truong.ta@qltg.vn" },
    update: {},
    create: {
      email: "truong.ta@qltg.vn",
      passwordHash: hash("Trogiang@123"),
      fullName: "Đỗ Nguyễn Quang Trường",
      phone: "0838153778",
      role: Role.TA,
      mustChangePassword: false,
      birthYear: 2004,
      university: "ĐH Sư Phạm TP.HCM",
      major: "Sư phạm Toán học",
      permanentAddress: "TP. Hồ Chí Minh",
      temporaryAddress: "Quận Gò Vấp, TP.HCM",
    },
  });

  const ta2 = await prisma.user.upsert({
    where: { email: "linh.ta@qltg.vn" },
    update: {},
    create: {
      email: "linh.ta@qltg.vn",
      passwordHash: hash("Trogiang@123"),
      fullName: "Nguyễn Thùy Linh",
      phone: "0912345678",
      role: Role.TA,
      mustChangePassword: false,
      birthYear: 2005,
      university: "ĐH Khoa học Tự nhiên TP.HCM",
      major: "Hóa học",
      permanentAddress: "Đồng Nai",
      temporaryAddress: "Quận Tân Bình, TP.HCM",
    },
  });

  // Phân phạm vi Tổ quản lý: quản lý cơ sở Gò Vấp và Điện Biên Phủ
  const existingScopes = await prisma.managerScope.count({ where: { managerId: manager.id } });
  if (existingScopes === 0) {
    await prisma.managerScope.createMany({
      data: [
        { managerId: manager.id, campusId: campusMap.get("GV")! },
        { managerId: manager.id, campusId: campusMap.get("DBP")! },
        { managerId: manager.id, campusId: campusMap.get("TSC")!, minGrade: 9, maxGrade: 9 },
      ],
    });
  }

  // 4. Tạo các lớp mẫu thực tế
  const sampleClasses = [
    {
      classCode: "3_6 CHUYÊN",
      rawTeachers: "Trần Nhật Quang (3) - Đỗ Trường Giang (5)",
      daysOfWeek: "3 - 5",
      timeRange: "17:45 - 19:15",
      taId: ta1.id,
    },
    {
      classCode: "T10A1",
      rawTeachers: "Nguyễn Văn Hùng",
      daysOfWeek: "2 - 4 - 6",
      timeRange: "17:30 - 19:00",
      taId: ta1.id,
    },
    {
      classCode: "H10U7",
      rawTeachers: "Lê Thị Mai",
      daysOfWeek: "7 - CN",
      timeRange: "08:00 - 09:30",
      taId: ta1.id,
    },
    {
      classCode: "T9PCN4",
      rawTeachers: "Phạm Quốc Bảo",
      daysOfWeek: "CN",
      timeRange: "14:00 - 16:00",
      taId: ta2.id,
    },
    {
      classCode: "7C1",
      rawTeachers: "Trần Nhật Quang",
      daysOfWeek: "3 - 5",
      timeRange: "19:15 - 20:45",
      taId: ta2.id,
    },
    {
      classCode: "1H11U7",
      rawTeachers: "Lê Thị Mai",
      daysOfWeek: "7",
      timeRange: "15:00 - 17:00",
      taId: ta2.id,
    },
    {
      classCode: "2KH9A",
      rawTeachers: "Võ Hoàng Nam",
      daysOfWeek: "2 - 4",
      timeRange: "17:45 - 19:15",
      taId: ta2.id,
    },
  ];

  const classMap = new Map<string, string>();
  for (const item of sampleClasses) {
    const parsed = parseClassCode(item.classCode);
    const campusId = campusMap.get(parsed.campusCode) || campusMap.get("TSC")!;
    const subjectId = subjectMap.get(parsed.subjectCode) || subjectMap.get("T")!;

    const cls = await prisma.class.upsert({
      where: { classCode: parsed.rawCode },
      update: {
        daysOfWeek: item.daysOfWeek,
        timeRange: item.timeRange,
        rawTeachers: item.rawTeachers,
      },
      create: {
        classCode: parsed.rawCode,
        campusId,
        subjectId,
        grade: parsed.grade,
        shiftCode: parsed.shiftCode,
        sectionNo: parsed.sectionNo,
        isSpecialized: parsed.isSpecialized,
        daysOfWeek: item.daysOfWeek,
        timeRange: item.timeRange,
        rawTeachers: item.rawTeachers,
      },
    });
    classMap.set(cls.classCode, cls.id);

    // Gắn giáo viên
    const parsedTeachers = parseTeachersField(item.rawTeachers);
    for (const pt of parsedTeachers) {
      const teacher = await prisma.teacher.upsert({
        where: { fullName: pt.fullName },
        update: {},
        create: { fullName: pt.fullName },
      });
      await prisma.classTeacher.upsert({
        where: {
          classId_teacherId_dayLabel: {
            classId: cls.id,
            teacherId: teacher.id,
            dayLabel: pt.dayLabel || "",
          },
        },
        update: {},
        create: {
          classId: cls.id,
          teacherId: teacher.id,
          dayLabel: pt.dayLabel || "",
        },
      });
    }

    // Gắn trợ giảng
    await prisma.classTA.upsert({
      where: { classId_taId: { classId: cls.id, taId: item.taId } },
      update: {},
      create: { classId: cls.id, taId: item.taId },
    });
  }

  // 5. Tạo học sinh mẫu (có HS học nhiều môn cùng cấp lớp)
  const sampleStudents = [
    {
      studentCode: "0908200334",
      fullName: "Nguyễn Bảo Anh",
      gender: "Nam",
      dateOfBirth: "05/12/2009",
      schoolName: "Gia Định",
      contactName: "Nguyễn Thái Hà",
      contactPhone: "0933960299",
      secondaryPhone: "0347450048 (ba)",
      email: "ha.nguyenthai@gmail.com",
      currentGrade: 10,
      classes: ["T10A1", "H10U7"],
    },
    {
      studentCode: "0908200335",
      fullName: "Lê Minh Châu",
      gender: "Nữ",
      dateOfBirth: "18/04/2010",
      schoolName: "Nguyễn Thượng Hiền",
      contactName: "Lê Quốc Tuấn",
      contactPhone: "0903112233",
      secondaryPhone: "0903445566 (mẹ)",
      email: "tuan.le@gmail.com",
      currentGrade: 10,
      classes: ["T10A1", "H10U7"],
    },
    {
      studentCode: "0908200336",
      fullName: "Phạm Gia Huy",
      gender: "Nam",
      dateOfBirth: "22/08/2010",
      schoolName: "Bùi Thị Xuân",
      contactName: "Phạm Thị Lan",
      contactPhone: "0918223344",
      secondaryPhone: null,
      email: "lan.pham@gmail.com",
      currentGrade: 10,
      classes: ["T10A1"],
    },
    {
      studentCode: "0908200401",
      fullName: "Trần Khả Hân",
      gender: "Nữ",
      dateOfBirth: "10/01/2014",
      schoolName: "THCS Nguyễn Du",
      contactName: "Trần Văn Đức",
      contactPhone: "0988776655",
      secondaryPhone: null,
      email: "duc.tran@gmail.com",
      currentGrade: 6,
      classes: ["3_6 CHUYÊN"],
    },
    {
      studentCode: "0908200402",
      fullName: "Võ Hoàng Phúc",
      gender: "Nam",
      dateOfBirth: "14/06/2014",
      schoolName: "THCS Gò Vấp",
      contactName: "Võ Thị Mai",
      contactPhone: "0977665544",
      secondaryPhone: null,
      email: "mai.vo@gmail.com",
      currentGrade: 6,
      classes: ["3_6 CHUYÊN"],
    },
    {
      studentCode: "0908200501",
      fullName: "Đặng Ngọc Ánh",
      gender: "Nữ",
      dateOfBirth: "03/09/2011",
      schoolName: "THCS Lê Quý Đôn",
      contactName: "Đặng Minh Hải",
      contactPhone: "0909887766",
      secondaryPhone: null,
      email: "hai.dang@gmail.com",
      currentGrade: 9,
      classes: ["T9PCN4", "2KH9A"],
    },
  ];

  for (const st of sampleStudents) {
    const student = await prisma.student.upsert({
      where: { studentCode: st.studentCode },
      update: { fullName: st.fullName },
      create: {
        studentCode: st.studentCode,
        fullName: st.fullName,
        gender: st.gender,
        dateOfBirth: st.dateOfBirth,
        schoolName: st.schoolName,
        contactName: st.contactName,
        contactPhone: st.contactPhone,
        secondaryPhone: st.secondaryPhone,
        email: st.email,
        currentGrade: st.currentGrade,
        status: EnrollmentStatus.ACTIVE,
      },
    });

    for (const cCode of st.classes) {
      const cId = classMap.get(cCode);
      if (!cId) continue;
      await prisma.classStudent.upsert({
        where: { classId_studentId: { classId: cId, studentId: student.id } },
        update: {},
        create: { classId: cId, studentId: student.id, status: EnrollmentStatus.ACTIVE },
      });
    }
  }

  // 6. Tạo buổi học mẫu hôm nay + điểm danh mẫu cho lớp T10A1
  const t10Id = classMap.get("T10A1")!;
  const existingSessions = await prisma.classSession.count({ where: { classId: t10Id } });
  if (existingSessions === 0) {
    const today = new Date();
    today.setHours(17, 30, 0, 0);
    const session = await prisma.classSession.create({
      data: {
        classId: t10Id,
        sessionDate: today,
        timeRange: "17:30 - 19:00",
        taId: ta1.id,
        topic: "Hàm số bậc hai & Bài tập ôn chương",
      },
    });

    const enrolled = await prisma.classStudent.findMany({ where: { classId: t10Id } });
    for (let i = 0; i < enrolled.length; i++) {
      await prisma.attendance.create({
        data: {
          sessionId: session.id,
          studentId: enrolled[i].studentId,
          status: i === 1 ? AttendanceStatus.LATE : AttendanceStatus.PRESENT,
          lateMinutes: i === 1 ? 10 : null,
          recordedById: ta1.id,
        },
      });
      await prisma.homeworkRecord.create({
        data: {
          sessionId: session.id,
          studentId: enrolled[i].studentId,
          status: i === 2 ? HomeworkStatus.INCOMPLETE : HomeworkStatus.COMPLETED,
          recordedById: ta1.id,
        },
      });
    }
  }

  // 7. Tạo nhiệm vụ & cảnh báo trễ hạn mẫu cho TA1 để test Popup cảnh báo
  const existingTasks = await prisma.task.count();
  if (existingTasks === 0) {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const overdueTask = await prisma.task.create({
      data: {
        title: "Hoàn tất nhập điểm kiểm tra giữa kỳ lớp T10A1",
        description: "Nhập đủ điểm bài kiểm tra số 1 và ghi nhận các em vắng thi để báo phụ huynh.",
        classId: t10Id,
        assigneeId: ta1.id,
        creatorId: manager.id,
        dueAt: yesterday,
        priority: TaskPriority.HIGH,
        status: TaskStatus.OVERDUE,
        remindedCount: 1,
        lastRemindedAt: new Date(),
      },
    });

    await prisma.task.create({
      data: {
        title: "Gọi phụ huynh các em thiếu BTVN lớp 3_6 CHUYÊN",
        description: "Tổng hợp danh sách thiếu BTVN tuần này và cập nhật ghi chú.",
        classId: classMap.get("3_6 CHUYÊN")!,
        assigneeId: ta1.id,
        creatorId: academic.id,
        dueAt: tomorrow,
        priority: TaskPriority.MEDIUM,
        status: TaskStatus.PENDING,
      },
    });

    await prisma.warning.create({
      data: {
        targetUserId: ta1.id,
        issuedById: manager.id,
        taskId: overdueTask.id,
        classId: t10Id,
        level: WarningLevel.WARNING,
        title: "Cảnh báo trễ hạn: Nhập điểm giữa kỳ lớp T10A1",
        message: "Nhiệm vụ nhập điểm giữa kỳ lớp T10A1 đã quá hạn. Vui lòng hoàn tất trong ngày hôm nay.",
        emailSent: true,
      },
    });

    await prisma.emailLog.create({
      data: {
        toEmail: ta1.email,
        subject: "[Cảnh báo trễ hạn] Nhập điểm giữa kỳ lớp T10A1",
        body: "Chào Đỗ Nguyễn Quang Trường,\nNhiệm vụ nhập điểm giữa kỳ lớp T10A1 đã quá hạn. Vui lòng hoàn tất ngay.",
        status: "SIMULATED",
      },
    });
  }

  console.log("Khởi tạo dữ liệu mẫu thành công!");
  console.log("Tài khoản Admin:", admin.email, "/ Admin@123");
  console.log("Tài khoản Phòng Giáo vụ:", academic.email, "/ Giaovu@123");
  console.log("Tài khoản Tổ Quản lý:", manager.email, "/ Quanly@123");
  console.log("Tài khoản Trợ giảng 1:", ta1.email, "/ Trogiang@123");
  console.log("Tài khoản Trợ giảng 2:", ta2.email, "/ Trogiang@123");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
