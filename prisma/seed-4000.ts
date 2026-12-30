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
import { parseDaysOfWeek, parseTimeRange } from "../src/lib/class-parser";
import { resolveOfficialSchedule, SUBJECT_SHIFT_RULES } from "../src/lib/schedule-rules";
import { DEFAULT_EXAM_TEMPLATES } from "../src/lib/exam-templates";

const prisma = new PrismaClient();

let seedVal = 20261231;
function rand() {
  seedVal = (seedVal * 1664525 + 1013904223) % 4294967296;
  return seedVal / 4294967296;
}
function pick<T>(arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}

const LAST_NAMES = [
  "Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ",
  "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý",
];
const MID_M = ["Minh", "Gia", "Quốc", "Hoàng", "Đức", "Anh", "Bảo", "Nhật", "Trọng", "Khánh", "Thành", "Tấn"];
const MID_F = ["Ngọc", "Thùy", "Khả", "Phương", "Thanh", "Minh", "Bảo", "Thảo", "Khánh", "Quỳnh", "Gia", "Mỹ"];
const FIRST_M = ["An", "Huy", "Khang", "Phúc", "Nam", "Khoa", "Dũng", "Quân", "Long", "Đạt", "Tuấn", "Bình", "Kiên", "Phát"];
const FIRST_F = ["Châu", "Hân", "Linh", "Nhi", "Vy", "Trang", "Thư", "Ngân", "My", "Quỳnh", "Yến", "Tâm", "Chi", "Hà"];

const SCHOOLS_PRIMARY = ["Tiểu học Ánh Dương", "Tiểu học Sao Mai", "Tiểu học Bình Minh", "Tiểu học Hòa Bình"];
const SCHOOLS_MIDDLE = ["THCS Hoa Sen", "THCS Minh Khai", "THCS Đại Đồng", "THCS Đông Đô", "THCS Nam Việt"];
const SCHOOLS_HIGH = ["THPT Ánh Sáng", "THPT Bắc Đẩu", "THPT Phương Nam", "THPT Trí Đức", "THPT Bình An"];
const UNIVERSITIES = [
  "ĐH Sư Phạm (Demo)",
  "ĐH Khoa học Tự nhiên (Demo)",
  "ĐH Bách Khoa (Demo)",
  "ĐH Kinh tế (Demo)",
  "ĐH Ngoại ngữ (Demo)",
];
const MAJORS = ["Sư phạm Toán", "Toán ứng dụng", "Vật lý học", "Hóa học", "Ngôn ngữ Anh", "Sư phạm Văn"];

function genName(isMale: boolean) {
  return `${pick(LAST_NAMES)} ${pick(isMale ? MID_M : MID_F)} ${pick(isMale ? FIRST_M : FIRST_F)}`;
}

function toMinutes(hhmm: string | null): number {
  if (!hhmm) return 0;
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function hasScheduleConflict(
  existing: Array<{ days: number[]; start: number; end: number }>,
  days: number[],
  start: number,
  end: number
): boolean {
  for (const ex of existing) {
    const shareDay = days.some((d) => ex.days.includes(d));
    if (shareDay && start < ex.end && end > ex.start) {
      return true;
    }
  }
  return false;
}

async function wipeAllData() {
  console.log("Đang xóa sạch toàn bộ dữ liệu cũ...");
  await prisma.parentCallLog.deleteMany();
  await prisma.parentCallCampaign.deleteMany();
  await prisma.announcementRead.deleteMany();
  await prisma.announcement.deleteMany();
  await prisma.workTimesheet.deleteMany();
  await prisma.timesheetLock.deleteMany();
  await prisma.systemSetting.deleteMany();
  await prisma.meetingAttendance.deleteMany();
  await prisma.meeting.deleteMany();
  await prisma.warning.deleteMany();
  await prisma.task.deleteMany();
  await prisma.examScore.deleteMany();
  await prisma.exam.deleteMany();
  await prisma.examTemplate.deleteMany();
  await prisma.homeworkRecord.deleteMany();
  await prisma.attendance.deleteMany();
  await prisma.classSession.deleteMany();
  await prisma.classStudent.deleteMany();
  await prisma.classTA.deleteMany();
  await prisma.classTeacher.deleteMany();
  await prisma.managerScope.deleteMany();
  await prisma.student.deleteMany();
  await prisma.class.deleteMany();
  await prisma.teacher.deleteMany();
  await prisma.holiday.deleteMany();
  await prisma.academicTerm.deleteMany();
  await prisma.emailLog.deleteMany();
  await prisma.user.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.campus.deleteMany();
  console.log("Đã xóa sạch hoàn toàn dữ liệu cũ.");
}

async function main() {
  console.log("=== KHỞI TẠO DỮ LIỆU GIẢ ĐỊNH: 4.000 HS, 150 TG, TKB CHUẨN (BỎ MÔN SINH) ===");
  await wipeAllData();

  const hash = (pw: string) => bcrypt.hashSync(pw, 10);
  const pwAdmin = hash("Admin@123");
  const pwGiaovu = hash("Giaovu@123");
  const pwQuanly = hash("Quanly@123");
  const pwTuvan = hash("Tuvan@123");
  const pwTA = hash("Trogiang@123");

  // 1. 5 Cơ sở
  const campusesDef = [
    { code: "PNT", name: "Phạm Ngọc Thạch (TSC)", classPrefix: "", minGrade: 1, maxGrade: 9 },
    { code: "DBP", name: "Điện Biên Phủ", classPrefix: "", minGrade: 10, maxGrade: 12 },
    { code: "XH", name: "Xuân Hồng", classPrefix: "1", minGrade: 1, maxGrade: 12 },
    { code: "LDH", name: "Lê Đại Hành", classPrefix: "2", minGrade: 1, maxGrade: 12 },
    { code: "GV", name: "Gò Vấp", classPrefix: "3", minGrade: 1, maxGrade: 12 },
  ];
  const campusMap = new Map<string, string>();
  const campusList: Array<{ id: string; code: string; name: string; classPrefix: string }> = [];
  for (const c of campusesDef) {
    const rec = await prisma.campus.create({ data: c });
    campusMap.set(rec.code, rec.id);
    campusList.push(rec);
  }

  // 2. 9 Môn học (ĐÃ BỎ MÔN SINH HỌC)
  const subjectsDef = [
    { code: "T", name: "Toán" },
    { code: "L", name: "Vật Lý" },
    { code: "H", name: "Hóa Học" },
    { code: "E", name: "Tiếng Anh" },
    { code: "IQ", name: "Toán Tư Duy (IQ)" },
    { code: "KH", name: "Khoa Học Tự Nhiên" },
    { code: "V", name: "Ngữ Văn" },
    { code: "C", name: "Toán Chuyên (PNT)" },
    { code: "CHUYEN", name: "Toán Chuyên / Nâng cao" },
  ];
  const subjectMap = new Map<string, string>();
  for (const s of subjectsDef) {
    const rec = await prisma.subject.create({ data: s });
    subjectMap.set(rec.code, rec.id);
  }

  // 3. 16 Tài khoản Quản trị / Giáo vụ / Tổ Quản lý / Tư vấn
  const admin = await prisma.user.create({
    data: {
      email: "admin@titan.edu.vn",
      passwordHash: pwAdmin,
      fullName: "Admin TITAN EDUCATION",
      phone: "0900000000",
      role: Role.ADMIN,
      mustChangePassword: false,
    },
  });

  const vGiau = await prisma.user.create({
    data: {
      email: "v.giau@titan.edu.vn",
      passwordHash: pwGiaovu,
      fullName: "V.Giau (Phòng Giáo vụ)",
      phone: "0900000011",
      role: Role.ACADEMIC_AFFAIRS,
      mustChangePassword: false,
    },
  });
  const kOanh = await prisma.user.create({
    data: {
      email: "k.oanh@titan.edu.vn",
      passwordHash: pwGiaovu,
      fullName: "K.Oanh (Phòng Giáo vụ)",
      phone: "0900000012",
      role: Role.ACADEMIC_AFFAIRS,
      mustChangePassword: false,
    },
  });
  const hAnh = await prisma.user.create({
    data: {
      email: "h.anh@titan.edu.vn",
      passwordHash: pwGiaovu,
      fullName: "H.Anh (Phòng Giáo vụ)",
      phone: "0900000013",
      role: Role.ACADEMIC_AFFAIRS,
      mustChangePassword: false,
    },
  });

  const mgDefs = [
    { key: "dLinh", email: "d.linh@titan.edu.vn", fullName: "Đ.Linh (Tổ Quản lý)", phone: "0900000021" },
    { key: "mNhan", email: "m.nhan@titan.edu.vn", fullName: "M.Nhân (Tổ Quản lý)", phone: "0900000022" },
    { key: "pThao", email: "p.thao@titan.edu.vn", fullName: "P.Thao (Tổ Quản lý)", phone: "0900000023" },
    { key: "pThuy", email: "p.thuy@titan.edu.vn", fullName: "P.Thuy (Tổ Quản lý)", phone: "0900000024" },
    { key: "nSang", email: "n.sang@titan.edu.vn", fullName: "N.Sang (Tổ Quản lý)", phone: "0900000025" },
    { key: "tDieu", email: "t.dieu@titan.edu.vn", fullName: "T.Dieu (Tổ Quản lý)", phone: "0900000026" },
    { key: "aTuan", email: "a.tuan@titan.edu.vn", fullName: "A.Tuan (Tổ Quản lý)", phone: "0900000027" },
  ];
  const mgMap = new Map<string, string>();
  for (const m of mgDefs) {
    const u = await prisma.user.create({
      data: {
        email: m.email,
        passwordHash: pwQuanly,
        fullName: m.fullName,
        phone: m.phone,
        role: Role.MANAGEMENT_TEAM,
        mustChangePassword: false,
      },
    });
    mgMap.set(m.key, u.id);
  }

  const tvDefs = [
    { campusCode: "PNT", email: "tuvan.pnt@titan.edu.vn", fullName: "Tuvan.PNT (Phạm Ngọc Thạch)", phone: "0900000031" },
    { campusCode: "DBP", email: "tuvan.dbp@titan.edu.vn", fullName: "Tuvan.DBP (Điện Biên Phủ)", phone: "0900000032" },
    { campusCode: "XH", email: "tuvan.xh@titan.edu.vn", fullName: "Tuvan.XH (Xuân Hồng)", phone: "0900000033" },
    { campusCode: "LDH", email: "tuvan.ldh@titan.edu.vn", fullName: "Tuvan.LDH (Lê Đại Hành)", phone: "0900000034" },
    { campusCode: "GV", email: "tuvan.gv@titan.edu.vn", fullName: "Tuvan.GV (Gò Vấp)", phone: "0900000035" },
  ];
  const tvScopes: Array<{ managerId: string; campusId: string }> = [];
  for (const tv of tvDefs) {
    const u = await prisma.user.create({
      data: {
        email: tv.email,
        passwordHash: pwTuvan,
        fullName: tv.fullName,
        phone: tv.phone,
        role: Role.CONSULTANT,
        mustChangePassword: false,
      },
    });
    tvScopes.push({ managerId: u.id, campusId: campusMap.get(tv.campusCode)! });
  }

  // 4. Quy tắc Phân công Quản lý (bỏ môn Sinh học)
  const C = (code: string) => campusMap.get(code)!;
  const S = (code: string) => subjectMap.get(code)!;
  const fourBranches = [C("PNT"), C("XH"), C("DBP"), C("LDH")];

  const koanhHanhRules = (managerId: string) => [
    { managerId, subjectId: S("IQ"), minGrade: 2, maxGrade: 3 },
    { managerId, campusId: C("GV"), subjectId: S("IQ"), minGrade: 4, maxGrade: 5 },
    { managerId, subjectId: S("E") },
    { managerId, campusId: C("GV"), subjectId: S("KH") },
    { managerId, campusId: C("GV"), subjectId: S("L") },
    { managerId, campusId: C("GV"), subjectId: S("H") },
    { managerId, onlyNoTA: true },
  ];

  await prisma.managerScope.createMany({
    data: [
      ...koanhHanhRules(kOanh.id),
      ...koanhHanhRules(hAnh.id),
      { managerId: mgMap.get("dLinh")!, campusId: C("XH"), subjectId: S("T"), minGrade: 6, maxGrade: 12 },
      { managerId: mgMap.get("dLinh")!, campusId: C("XH"), subjectId: S("CHUYEN"), minGrade: 6, maxGrade: 12 },
      { managerId: mgMap.get("dLinh")!, campusId: C("GV"), subjectId: S("CHUYEN"), minGrade: 6, maxGrade: 12, onlySpecialized: true },
      ...fourBranches.map((cid) => ({ managerId: mgMap.get("mNhan")!, campusId: cid, subjectId: S("KH"), minGrade: 6, maxGrade: 6 })),
      ...fourBranches.map((cid) => ({ managerId: mgMap.get("mNhan")!, campusId: cid, subjectId: S("KH"), minGrade: 9, maxGrade: 9 })),
      ...fourBranches.map((cid) => ({ managerId: mgMap.get("mNhan")!, campusId: cid, subjectId: S("L"), minGrade: 10, maxGrade: 12 })),
      { managerId: mgMap.get("pThao")!, campusId: C("PNT"), subjectId: S("T"), minGrade: 6, maxGrade: 7 },
      { managerId: mgMap.get("pThao")!, campusId: C("PNT"), subjectId: S("C"), minGrade: 6, maxGrade: 7 },
      ...fourBranches.map((cid) => ({ managerId: mgMap.get("pThuy")!, campusId: cid, subjectId: S("KH"), minGrade: 7, maxGrade: 8 })),
      ...fourBranches.map((cid) => ({ managerId: mgMap.get("pThuy")!, campusId: cid, subjectId: S("H"), minGrade: 10, maxGrade: 12 })),
      { managerId: mgMap.get("nSang")!, campusId: C("PNT"), subjectId: S("T"), minGrade: 9, maxGrade: 9 },
      { managerId: mgMap.get("nSang")!, campusId: C("PNT"), subjectId: S("C"), minGrade: 9, maxGrade: 9 },
      { managerId: mgMap.get("nSang")!, campusId: C("DBP"), subjectId: S("T"), minGrade: 12, maxGrade: 12 },
      { managerId: mgMap.get("nSang")!, campusId: C("DBP"), subjectId: S("CHUYEN"), minGrade: 12, maxGrade: 12 },
      { managerId: mgMap.get("tDieu")!, campusId: C("PNT"), subjectId: S("T"), minGrade: 8, maxGrade: 8 },
      { managerId: mgMap.get("tDieu")!, campusId: C("PNT"), subjectId: S("C"), minGrade: 8, maxGrade: 8 },
      { managerId: mgMap.get("tDieu")!, campusId: C("LDH"), subjectId: S("IQ"), minGrade: 4, maxGrade: 5 },
      { managerId: mgMap.get("tDieu")!, campusId: C("LDH"), subjectId: S("T"), minGrade: 6, maxGrade: 12 },
      { managerId: mgMap.get("tDieu")!, campusId: C("LDH"), subjectId: S("CHUYEN"), minGrade: 6, maxGrade: 12 },
      { managerId: mgMap.get("aTuan")!, campusId: C("DBP"), subjectId: S("T"), minGrade: 10, maxGrade: 11 },
      { managerId: mgMap.get("aTuan")!, campusId: C("DBP"), subjectId: S("CHUYEN"), minGrade: 10, maxGrade: 11 },
      { managerId: mgMap.get("aTuan")!, campusId: C("PNT"), subjectId: S("IQ"), minGrade: 4, maxGrade: 5 },
      ...tvScopes,
    ],
  });

  // 5. Tạo 150 Trợ giảng ảo (dùng createMany cho cực nhanh) + 60 Giáo viên ảo
  const taCreateRows = [];
  for (let i = 1; i <= 150; i++) {
    const idx = i < 100 ? String(i).padStart(2, "0") : String(i);
    const pad3 = String(i).padStart(3, "0");
    taCreateRows.push({
      email: `ta${idx}@demo.titan.local`,
      passwordHash: pwTA,
      fullName: `TG.${pad3} ${genName(i % 2 === 1)}`,
      phone: `0901000${pad3}`,
      role: Role.TA,
      mustChangePassword: false,
      birthYear: 2001 + (i % 5),
      university: pick(UNIVERSITIES),
      major: pick(MAJORS),
      permanentAddress: "TP. Hồ Chí Minh (Demo)",
      temporaryAddress: `Quận ${1 + (i % 12)}, TP.HCM (Demo)`,
    });
  }
  await prisma.user.createMany({ data: taCreateRows });
  const tas = await prisma.user.findMany({
    where: { role: Role.TA },
    select: { id: true, fullName: true, email: true },
    orderBy: { phone: "asc" },
  });

  const teacherCreateRows = [];
  for (let i = 1; i <= 60; i++) {
    const idx = String(i).padStart(2, "0");
    teacherCreateRows.push({
      fullName: `GV.${idx} ${genName(i % 2 === 0)}`,
      phone: `09020000${idx}`,
      email: `gv${idx}@demo.titan.local`,
    });
  }
  await prisma.teacher.createMany({ data: teacherCreateRows });
  const teachers = await prisma.teacher.findMany({ orderBy: { fullName: "asc" } });

  // 6. Học kỳ hiện tại
  const today = new Date();
  const week1Start = new Date(today);
  const diffMon = today.getDay() === 0 ? -6 : 1 - today.getDay();
  week1Start.setDate(today.getDate() + diffMon - 14);
  week1Start.setHours(0, 0, 0, 0);

  await prisma.academicTerm.create({
    data: {
      name: "Học kỳ 1 (2026-2027)",
      week1StartDate: week1Start,
      totalWeeks: 20,
      isCurrent: true,
    },
  });

  // 7. Sinh ~275 Lớp học theo ĐÚNG 100% quy tắc TKB chính thức
  interface ClassBlueprint {
    code: string;
    campusCode: string;
    subjectCode: string;
    grade: number;
    shiftCode: string | null;
    sectionNo: string | null;
    isSpecialized: boolean;
    noTA: boolean;
  }

  const blueprints: ClassBlueprint[] = [];
  const usedCodes = new Set<string>();

  const pushExact = (
    code: string,
    campusCode: string,
    subjectCode: string,
    grade: number,
    opts?: { spec?: boolean; noTA?: boolean; shift?: string | null }
  ) => {
    if (usedCodes.has(code)) return;
    usedCodes.add(code);
    blueprints.push({
      code,
      campusCode,
      subjectCode,
      grade,
      shiftCode: opts?.shift ?? null,
      sectionNo: null,
      isSpecialized: Boolean(opts?.spec || subjectCode === "C" || subjectCode === "CHUYEN"),
      noTA: Boolean(opts?.noTA),
    });
  };

  const pushRegular = (
    campusCode: string,
    subjectCode: string,
    grade: number,
    shifts: string[],
    opts?: { sectionsPerShift?: number; noTALast?: boolean }
  ) => {
    const campus = campusList.find((c) => c.code === campusCode)!;
    const secCount = opts?.sectionsPerShift ?? 1;
    shifts.forEach((sh, sIdx) => {
      for (let sec = 1; sec <= secCount; sec++) {
        const sep = /\d$/.test(sh) ? "." : "";
        const suffix = secCount === 1 ? "" : `${sep}${sec}`;
        const code = `${campus.classPrefix}${subjectCode}${grade}${sh}${suffix}`;
        if (usedCodes.has(code)) continue;
        usedCodes.add(code);
        blueprints.push({
          code,
          campusCode,
          subjectCode,
          grade,
          shiftCode: sh,
          sectionNo: secCount === 1 ? null : String(sec),
          isSpecialized: false,
          noTA: Boolean(opts?.noTALast && sIdx === shifts.length - 1 && sec === secCount),
        });
      }
    });
  };

  // --- Đưa toàn bộ Bảng 2 (các lớp cố định lịch) ---
  pushExact("10 CHUYÊN", "DBP", "CHUYEN", 10, { spec: true });
  pushExact("T10G1", "DBP", "T", 10, { shift: "G" });
  pushExact("T10G2", "DBP", "T", 10, { shift: "G" });

  // Toán Chuyên PNT (6C1..9C4)
  pushExact("6C1", "PNT", "C", 6, { spec: true });
  pushExact("6C2", "PNT", "C", 6, { spec: true });
  pushExact("6C3", "PNT", "C", 6, { spec: true });
  pushExact("7C1", "PNT", "C", 7, { spec: true });
  pushExact("7C2", "PNT", "C", 7, { spec: true });
  pushExact("7C3", "PNT", "C", 7, { spec: true });
  pushExact("7C4", "PNT", "C", 7, { spec: true });
  pushExact("8C1", "PNT", "C", 8, { spec: true });
  pushExact("8C2", "PNT", "C", 8, { spec: true });
  pushExact("8C4", "PNT", "C", 8, { spec: true });
  pushExact("9C1", "PNT", "C", 9, { spec: true });
  pushExact("9C2", "PNT", "C", 9, { spec: true });
  pushExact("9C3", "PNT", "C", 9, { spec: true });
  pushExact("9C4", "PNT", "C", 9, { spec: true });

  // Toán Chuyên 3 chi nhánh (1_6..3_9 CHUYÊN)
  for (const [prefix, cCode] of [["1", "XH"], ["2", "LDH"], ["3", "GV"]] as const) {
    for (const g of [6, 7, 8, 9]) {
      pushExact(`${prefix}_${g} CHUYÊN`, cCode, "CHUYEN", g, {
        spec: true,
        noTA: cCode === "GV" && g === 6, // Đ.Linh có lớp Chuyên GV không TG
      });
    }
  }

  // Tiếng Anh Bảng 2
  pushExact("E8A", "PNT", "E", 8, { shift: "A" });
  pushExact("E8B", "PNT", "E", 8, { shift: "B" });
  pushExact("E8F", "PNT", "E", 8, { shift: "F" });
  pushExact("E9 CHUYÊN", "PNT", "E", 9, { spec: true });
  pushExact("E9A", "PNT", "E", 9, { shift: "A" });
  pushExact("E9B", "PNT", "E", 9, { shift: "B" });
  pushExact("E9D1", "PNT", "E", 9, { shift: "D" });
  pushExact("E9D2", "PNT", "E", 9, { shift: "D" });
  pushExact("E9F", "PNT", "E", 9, { shift: "F" });
  pushExact("E12A", "DBP", "E", 12, { shift: "A" });
  pushExact("E12B", "DBP", "E", 12, { shift: "B" });
  pushExact("1E8A", "XH", "E", 8, { shift: "A" });
  pushExact("1E8B", "XH", "E", 8, { shift: "B" });
  pushExact("1E9D", "XH", "E", 9, { shift: "D" });
  pushExact("1E9F", "XH", "E", 9, { shift: "F" });
  pushExact("2E9D", "LDH", "E", 9, { shift: "D" });
  pushExact("2E9F", "LDH", "E", 9, { shift: "F" });
  pushExact("3E9A", "GV", "E", 9, { shift: "A" });
  pushExact("3E9B", "GV", "E", 9, { shift: "B" });

  // --- Các lớp thường theo Bảng 1 ---
  // PNT (Khối 2–9)
  pushRegular("PNT", "IQ", 2, ["A2", "D3", "P", "CN_S1"]);
  pushRegular("PNT", "IQ", 3, ["A4", "A6", "Q", "CN_S2"]);
  pushRegular("PNT", "IQ", 4, ["A2", "D5", "T", "U"], { noTALast: true }); // A.Tuan có lớp không TG
  pushRegular("PNT", "IQ", 5, ["A4", "D3", "P", "CN_S1"]);
  pushRegular("PNT", "T", 6, ["A", "D", "PCN"], { sectionsPerShift: 2, noTALast: true }); // P.Thao có lớp không TG
  pushRegular("PNT", "T", 7, ["A", "B", "D", "QCN"], { sectionsPerShift: 2 });
  pushRegular("PNT", "T", 8, ["A", "D", "F", "U7"], { sectionsPerShift: 2, noTALast: true }); // T.Dieu có lớp không TG
  pushRegular("PNT", "T", 9, ["A", "B", "D", "CN"], { sectionsPerShift: 2, noTALast: true }); // N.Sang có lớp không TG
  pushRegular("PNT", "KH", 6, ["A", "D", "PCN"], { noTALast: true }); // M.Nhân có lớp không TG
  pushRegular("PNT", "KH", 7, ["A", "D", "QCN"], { noTALast: true }); // P.Thuy có lớp không TG
  pushRegular("PNT", "KH", 8, ["B", "F", "PCN"]);
  pushRegular("PNT", "KH", 9, ["A", "D", "QCN"]);
  pushRegular("PNT", "V", 8, ["A", "D", "CN_S1"]);
  pushRegular("PNT", "V", 9, ["B", "F", "PCN"]);

  // DBP (Khối 10–12)
  pushRegular("DBP", "T", 10, ["A", "B", "D", "U7"], { sectionsPerShift: 2, noTALast: true }); // A.Tuan có lớp không TG
  pushRegular("DBP", "T", 11, ["A", "B", "D", "F", "PCN"], { sectionsPerShift: 2 });
  pushRegular("DBP", "T", 12, ["A", "B", "D", "F", "CN"], { sectionsPerShift: 2, noTALast: true }); // N.Sang có lớp không TG
  pushRegular("DBP", "L", 10, ["A", "D", "U7"]);
  pushRegular("DBP", "L", 11, ["A", "D", "CN"], { noTALast: true }); // M.Nhân có lớp không TG
  pushRegular("DBP", "L", 12, ["A", "B", "CN"]); // Khối 12 tự lấy 12A (2-4-6), 12B (2-4-6), 12CN (07:30-11:30)!
  pushRegular("DBP", "H", 10, ["A", "D", "U7"]);
  pushRegular("DBP", "H", 11, ["B", "F", "CN"], { noTALast: true }); // P.Thuy có lớp không TG
  pushRegular("DBP", "H", 12, ["A", "B", "CN"]);
  pushRegular("DBP", "E", 10, ["PCN", "QCN", "U7"]);
  pushRegular("DBP", "E", 11, ["PCN", "U7"]);
  pushRegular("DBP", "E", 12, ["DF"]); // E12DF -> Thứ 7 17:45-21:00
  pushRegular("DBP", "V", 12, ["DF", "U7"]); // V12DF -> Thứ 7 17:45-21:00

  // XH (Khối 2–12)
  pushRegular("XH", "IQ", 2, ["A2", "P"]);
  pushRegular("XH", "IQ", 3, ["A4", "Q"]);
  pushRegular("XH", "IQ", 4, ["D3", "T"]);
  pushRegular("XH", "IQ", 5, ["D5", "CN_S1"]);
  for (const g of [6, 7, 8, 9, 10, 11, 12]) {
    pushRegular("XH", "T", g, ["A", "D", "U7"], { noTALast: g === 8 }); // Đ.Linh có lớp XH không TG
  }
  pushRegular("XH", "KH", 6, ["A", "D"]);
  pushRegular("XH", "KH", 7, ["B", "F"]);
  pushRegular("XH", "KH", 8, ["A", "PCN"]);
  pushRegular("XH", "KH", 9, ["D", "QCN"]);
  pushRegular("XH", "L", 10, ["A", "U7"]);
  pushRegular("XH", "L", 11, ["D", "CN"]);
  pushRegular("XH", "L", 12, ["A", "CN"]);
  pushRegular("XH", "H", 10, ["B", "U7"]);
  pushRegular("XH", "H", 11, ["F", "CN"]);
  pushRegular("XH", "H", 12, ["B", "CN"], { noTALast: true });
  pushRegular("XH", "E", 10, ["PCN", "U7"]);
  pushRegular("XH", "V", 9, ["A", "CN_S2"]);

  // LDH (Khối 2–12)
  pushRegular("LDH", "IQ", 2, ["A6", "P"]);
  pushRegular("LDH", "IQ", 3, ["D3", "Q"]);
  pushRegular("LDH", "IQ", 4, ["A2", "T"]);
  pushRegular("LDH", "IQ", 5, ["D5", "U"], { noTALast: true }); // T.Dieu có lớp không TG
  for (const g of [6, 7, 8, 9, 10, 11, 12]) {
    pushRegular("LDH", "T", g, ["A", "D", "PCN"], { noTALast: g === 10 });
  }
  pushRegular("LDH", "KH", 6, ["A", "PCN"]);
  pushRegular("LDH", "KH", 7, ["D", "QCN"]);
  pushRegular("LDH", "KH", 8, ["B", "F"]);
  pushRegular("LDH", "KH", 9, ["A", "D"]);
  pushRegular("LDH", "L", 10, ["A", "D"]);
  pushRegular("LDH", "L", 11, ["U7", "CN"]);
  pushRegular("LDH", "L", 12, ["A", "B"]);
  pushRegular("LDH", "H", 10, ["B", "U7"]);
  pushRegular("LDH", "H", 11, ["D", "CN"]);
  pushRegular("LDH", "H", 12, ["A", "CN"]);
  pushRegular("LDH", "E", 11, ["QCN", "U7"]);

  // GV (Khối 2–12)
  pushRegular("GV", "IQ", 2, ["A2", "CN_S1"]);
  pushRegular("GV", "IQ", 3, ["D3", "CN_S2"]);
  pushRegular("GV", "IQ", 4, ["A4", "P"]);
  pushRegular("GV", "IQ", 5, ["D5", "Q"], { noTALast: true }); // K.Oanh / H.Anh có lớp không TG
  for (const g of [6, 7, 8, 9, 10, 11, 12]) {
    pushRegular("GV", "T", g, ["A", "D", "U7"]);
  }
  pushRegular("GV", "KH", 6, ["A", "D"]);
  pushRegular("GV", "KH", 7, ["B", "F"]);
  pushRegular("GV", "KH", 8, ["A", "PCN"]);
  pushRegular("GV", "KH", 9, ["D", "QCN"], { noTALast: true });
  pushRegular("GV", "L", 10, ["A", "U7"]);
  pushRegular("GV", "L", 11, ["D", "CN"]);
  pushRegular("GV", "L", 12, ["A", "CN"]);
  pushRegular("GV", "H", 10, ["B", "U7"]);
  pushRegular("GV", "H", 11, ["F", "CN"]);
  pushRegular("GV", "H", 12, ["B", "CN"]);
  pushRegular("GV", "E", 12, ["PCN", "DF"]);

  // Tạo lớp + gán GV + gán 150 TG (CHỐNG TRÙNG LỊCH 100%)
  const taBooked = new Map<string, Array<{ days: number[]; start: number; end: number }>>();
  const createdClasses: Array<{
    id: string;
    classCode: string;
    campusCode: string;
    grade: number;
    taId: string | null;
  }> = [];

  const classTeacherBatch: Array<{ classId: string; teacherId: string; dayLabel: string }> = [];
  const classTABatch: Array<{ classId: string; taId: string; isPrimary: boolean }> = [];
  let taCursor = 0;

  for (let i = 0; i < blueprints.length; i++) {
    const bp = blueprints[i];
    const campus = campusList.find((c) => c.code === bp.campusCode)!;

    // Tra cứu lịch chuẩn từ bảng quy tắc chính thức
    const official = resolveOfficialSchedule(bp.code, bp.subjectCode, bp.grade, bp.shiftCode) ||
      SUBJECT_SHIFT_RULES[bp.subjectCode]?.A || {
        daysOfWeek: "3 - 5",
        timeRange: "17:45 - 19:15",
      };

    const scheduleDays = parseDaysOfWeek(official.daysOfWeek);
    const { startTime, endTime } = parseTimeRange(official.timeRange);
    const startMin = toMinutes(startTime);
    const endMin = toMinutes(endTime);

    const t1 = teachers[i % teachers.length];
    const t2 = i % 6 === 0 && scheduleDays.length >= 2 ? teachers[(i + 11) % teachers.length] : null;
    const rawTeachers = t2
      ? `${t1.fullName} (${scheduleDays[0]}) - ${t2.fullName} (${scheduleDays[1]})`
      : t1.fullName;

    const cls = await prisma.class.create({
      data: {
        classCode: bp.code,
        campusId: campus.id,
        subjectId: S(bp.subjectCode),
        grade: bp.grade,
        shiftCode: bp.shiftCode,
        sectionNo: bp.sectionNo,
        isSpecialized: bp.isSpecialized,
        daysOfWeek: official.daysOfWeek,
        scheduleDays,
        startTime,
        endTime,
        timeRange: official.timeRange,
        rawTeachers,
      },
    });

    classTeacherBatch.push({
      classId: cls.id,
      teacherId: t1.id,
      dayLabel: t2 ? String(scheduleDays[0]) : "",
    });
    if (t2) {
      classTeacherBatch.push({
        classId: cls.id,
        teacherId: t2.id,
        dayLabel: String(scheduleDays[1]),
      });
    }

    let assignedTaId: string | null = null;
    if (!bp.noTA) {
      for (let tries = 0; tries < tas.length; tries++) {
        const candidate = tas[(taCursor + tries) % tas.length];
        const booked = taBooked.get(candidate.id) || [];
        if (!hasScheduleConflict(booked, scheduleDays, startMin, endMin)) {
          assignedTaId = candidate.id;
          booked.push({ days: scheduleDays, start: startMin, end: endMin });
          taBooked.set(candidate.id, booked);
          taCursor = (taCursor + tries + 1) % tas.length;
          break;
        }
      }
      if (assignedTaId) {
        classTABatch.push({ classId: cls.id, taId: assignedTaId, isPrimary: true });
      }
    }

    createdClasses.push({
      id: cls.id,
      classCode: cls.classCode,
      campusCode: bp.campusCode,
      grade: bp.grade,
      taId: assignedTaId,
    });
  }

  await prisma.classTeacher.createMany({ data: classTeacherBatch, skipDuplicates: true });
  await prisma.classTA.createMany({ data: classTABatch, skipDuplicates: true });

  console.log(
    `Đã tạo ${createdClasses.length} lớp học chuẩn TKB (trong đó ${createdClasses.filter((c) => !c.taId).length} lớp chưa có TG), phân bổ cho ${tas.length} Trợ giảng không trùng lịch.`
  );

  // 8. 4.000 Học sinh ảo (800 HS / chi nhánh, học 1–3 môn cùng cấp lớp)
  const classesByCampusGrade = new Map<string, typeof createdClasses>();
  const gradesByCampus = new Map<string, number[]>();

  for (const c of createdClasses) {
    const k = `${c.campusCode}_${c.grade}`;
    const arr = classesByCampusGrade.get(k) || [];
    arr.push(c);
    classesByCampusGrade.set(k, arr);

    const gSet = gradesByCampus.get(c.campusCode) || [];
    if (!gSet.includes(c.grade)) {
      gSet.push(c.grade);
      gradesByCampus.set(c.campusCode, gSet);
    }
  }

  const TOTAL_STUDENTS = 4000;
  const studentRows = [];
  const studentMeta: Array<{ campusCode: string; grade: number }> = [];

  for (let i = 1; i <= TOTAL_STUDENTS; i++) {
    const campusCode = campusesDef[(i - 1) % 5].code;
    const availGrades = gradesByCampus.get(campusCode) || [10];
    const grade = availGrades[Math.floor(rand() * availGrades.length)];
    const isMale = rand() > 0.49;
    const code = `HS${String(i).padStart(5, "0")}`;
    const school =
      grade <= 5 ? pick(SCHOOLS_PRIMARY) : grade <= 9 ? pick(SCHOOLS_MIDDLE) : pick(SCHOOLS_HIGH);

    studentRows.push({
      studentCode: code,
      fullName: genName(isMale),
      gender: isMale ? "Nam" : "Nữ",
      dateOfBirth: `${String(1 + Math.floor(rand() * 28)).padStart(2, "0")}/${String(1 + Math.floor(rand() * 12)).padStart(2, "0")}/${2026 - grade - 6}`,
      schoolName: school,
      contactName: genName(!isMale),
      contactPhone: `0988${String(100000 + i).slice(-6)}`,
      secondaryPhone: rand() > 0.6 ? `0977${String(200000 + i).slice(-6)} (${isMale ? "ba" : "mẹ"})` : null,
      email: `ph${String(i).padStart(5, "0")}@demo.titan.local`,
      currentGrade: grade,
      status: EnrollmentStatus.ACTIVE,
    });
    studentMeta.push({ campusCode, grade });
  }

  for (let start = 0; start < studentRows.length; start += 500) {
    await prisma.student.createMany({ data: studentRows.slice(start, start + 500) });
  }

  const dbStudents = await prisma.student.findMany({
    select: { id: true, studentCode: true },
    orderBy: { studentCode: "asc" },
  });

  const enrollmentRows: Array<{
    classId: string;
    studentId: string;
    status: EnrollmentStatus;
    statusNote: string | null;
  }> = [];
  const activeStudentsByClass = new Map<string, string[]>();

  for (let i = 0; i < dbStudents.length; i++) {
    const st = dbStudents[i];
    const meta = studentMeta[i];
    const pool = classesByCampusGrade.get(`${meta.campusCode}_${meta.grade}`) || [];
    if (pool.length === 0) continue;

    const r = rand();
    const desired = r < 0.45 ? 1 : r < 0.8 ? 2 : 3;
    const count = Math.min(pool.length, desired);
    const startOffset = Math.floor(rand() * pool.length);
    const chosenIds = new Set<string>();

    for (let k = 0; k < count; k++) {
      const cls = pool[(startOffset + k) % pool.length];
      if (chosenIds.has(cls.id)) continue;
      chosenIds.add(cls.id);

      const stRand = rand();
      const enStatus: EnrollmentStatus =
        stRand < 0.93 ? "ACTIVE" : stRand < 0.97 ? "PAUSED" : "DROPPED";

      enrollmentRows.push({
        classId: cls.id,
        studentId: st.id,
        status: enStatus,
        statusNote:
          enStatus === "PAUSED"
            ? "Bảo lưu tạm thời (Demo)"
            : enStatus === "DROPPED"
            ? "Nghỉ học (Demo)"
            : null,
      });

      if (enStatus === "ACTIVE") {
        const list = activeStudentsByClass.get(cls.id) || [];
        list.push(st.id);
        activeStudentsByClass.set(cls.id, list);
      }
    }
  }

  for (let start = 0; start < enrollmentRows.length; start += 1000) {
    await prisma.classStudent.createMany({
      data: enrollmentRows.slice(start, start + 1000),
      skipDuplicates: true,
    });
  }

  console.log(`Đã tạo 4.000 học sinh ảo với ${enrollmentRows.length} lượt ghi danh nhiều môn.`);

  // 9. Kho 4 Biểu mẫu điểm thi chuẩn + Đợt Gọi PH hàng tháng
  for (const t of DEFAULT_EXAM_TEMPLATES) {
    await prisma.examTemplate.create({
      data: {
        code: t.code,
        name: t.name,
        description: t.description,
        structureJson: JSON.stringify(t.structure),
      },
    });
  }
  const mau4 = await prisma.examTemplate.findUnique({ where: { code: "MAU_4_PHAN" } });

  const dueCall = new Date();
  dueCall.setDate(dueCall.getDate() + 7);
  await prisma.parentCallCampaign.create({
    data: {
      title: `Gọi Phụ huynh báo cáo học tập Tháng ${dueCall.getMonth() + 1}/${dueCall.getFullYear()}`,
      monthKey: dueCall.toISOString().slice(0, 7),
      dueAt: dueCall,
      note: "Báo cáo chuyên cần, tình hình BTVN và điểm kiểm tra tháng vừa qua với Ba/Mẹ học sinh.",
      createdById: vGiau.id,
    },
  });

  // 10. Dữ liệu Điểm danh + BTVN đếm số bài + Điểm thi cho 15 lớp đầu (gồm cả lớp của ta01)
  const attBatch = [];
  const hwBatch = [];
  const scoreBatch = [];

  for (const cls of createdClasses.slice(0, 15)) {
    const sIds = activeStudentsByClass.get(cls.id) || [];
    if (sIds.length === 0) continue;

    for (let b = 1; b <= 2; b++) {
      const dt = new Date(today.getTime() - b * 3 * 24 * 3600 * 1000);
      dt.setHours(17, 45, 0, 0);
      const sess = await prisma.classSession.create({
        data: {
          classId: cls.id,
          sessionDate: dt,
          taId: cls.taId,
          status: SessionStatus.COMPLETED,
          topic: `Chuyên đề tuần ${3 - b}`,
          homeworkTotal: 10,
        },
      });
      for (const sid of sIds) {
        const r = rand();
        const attSt: AttendanceStatus =
          r < 0.8 ? "PRESENT" : r < 0.9 ? "LATE" : r < 0.96 ? "ABSENT_EXCUSED" : "ABSENT_UNEXCUSED";
        const isAbs = attSt === "ABSENT_EXCUSED" || attSt === "ABSENT_UNEXCUSED";
        attBatch.push({
          sessionId: sess.id,
          studentId: sid,
          status: attSt,
          lateMinutes: attSt === "LATE" ? pick([5, 10, 15]) : null,
          note: attSt === "ABSENT_EXCUSED" ? "Phụ huynh xin phép" : null,
          recordedById: cls.taId || kOanh.id,
        });
        const comp = isAbs ? null : Math.floor(6 + rand() * 5);
        hwBatch.push({
          sessionId: sess.id,
          studentId: sid,
          status: isAbs
            ? HomeworkStatus.COMPLETED
            : comp! >= 10
            ? HomeworkStatus.COMPLETED
            : HomeworkStatus.INCOMPLETE,
          completedCount: comp,
          recordedById: cls.taId || kOanh.id,
        });
      }
    }

    const ex = await prisma.exam.create({
      data: {
        classId: cls.id,
        title: "Kiểm tra thường xuyên số 1",
        examType: "REGULAR",
        examDate: new Date(today.getTime() - 7 * 24 * 3600 * 1000),
        maxScore: 10,
      },
    });
    for (const sid of sIds) {
      const isAbsent = rand() < 0.05;
      scoreBatch.push({
        examId: ex.id,
        studentId: sid,
        score: isAbsent ? null : Math.round((5 + rand() * 5) * 4) / 4,
        isAbsent,
        recordedById: cls.taId || kOanh.id,
      });
    }

    if (mau4) {
      await prisma.exam.create({
        data: {
          classId: cls.id,
          title: "Thi Cuối khóa Học kỳ I (Mẫu 4 phần)",
          examType: "FINAL",
          templateId: mau4.id,
          examDate: today,
          maxScore: 10,
        },
      });
    }
  }

  for (let i = 0; i < attBatch.length; i += 1000) {
    await prisma.attendance.createMany({ data: attBatch.slice(i, i + 1000), skipDuplicates: true });
  }
  for (let i = 0; i < hwBatch.length; i += 1000) {
    await prisma.homeworkRecord.createMany({ data: hwBatch.slice(i, i + 1000), skipDuplicates: true });
  }
  for (let i = 0; i < scoreBatch.length; i += 1000) {
    await prisma.examScore.createMany({ data: scoreBatch.slice(i, i + 1000), skipDuplicates: true });
  }

  // 11. Lịch họp 2 tuần/lần + Báo cáo họp cho 150 TG + Ngưỡng % vắng + Chấm công tháng
  const campusIds = campusList.map((c) => c.id);
  const meetingOffsets = [-28, -14, 0, 14];
  const meetAttBatch = [];

  for (let i = 0; i < meetingOffsets.length; i++) {
    const dt = new Date(today.getTime() + meetingOffsets[i] * 24 * 3600 * 1000);
    const m = await prisma.meeting.create({
      data: {
        title: `Họp Trợ giảng định kỳ (Kỳ ${i + 1})`,
        meetingDate: dt,
        startTime: "09:00",
        endTime: "10:30",
        pinCode: i === 2 ? "2468" : String(1100 + i * 1111),
        isRecurring: true,
        recurrenceWeeks: 2,
        createdById: vGiau.id,
        notes: "Giao ban định kỳ 2 tuần/lần tại các cơ sở TITAN EDUCATION.",
      },
    });

    if (meetingOffsets[i] < 0) {
      for (const ta of tas) {
        const r = rand();
        const st: AttendanceStatus =
          r < 0.78 ? "PRESENT" : r < 0.89 ? "LATE" : r < 0.96 ? "ABSENT_EXCUSED" : "ABSENT_UNEXCUSED";
        meetAttBatch.push({
          meetingId: m.id,
          userId: ta.id,
          campusId: pick(campusIds),
          status: st,
          lateMinutes: st === "LATE" ? pick([5, 10, 15]) : null,
          checkedInAt: st === "PRESENT" || st === "LATE" ? dt : null,
          recordedById: kOanh.id,
        });
      }
    }
  }
  await prisma.meetingAttendance.createMany({ data: meetAttBatch });

  await prisma.systemSetting.createMany({
    data: [
      { key: "TA_MAX_OVERALL_ABSENCE_PCT", value: "10" },
      { key: "TA_MAX_CLASS_ABSENCE_PCT", value: "15" },
    ],
  });

  const curMonthKey = today.toISOString().slice(0, 7);
  const tsBatch = [];
  for (let idx = 0; idx < 35; idx++) {
    const cls = createdClasses[idx];
    if (!cls) continue;
    const tId = teachers[idx % teachers.length].id;
    for (let d = 1; d <= 4; d++) {
      const wd = new Date(today.getFullYear(), today.getMonth(), Math.max(1, today.getDate() - d * 2), 12, 0, 0, 0);
      if (wd.toISOString().slice(0, 7) !== curMonthKey) continue;
      const gvAbsent = idx % 8 === 0 && d === 1;
      tsBatch.push({
        monthKey: curMonthKey,
        workDate: wd,
        classId: cls.id,
        personType: "TEACHER",
        targetKey: `TEACHER_${tId}`,
        userId: null,
        teacherId: tId,
        status: gvAbsent ? AttendanceStatus.ABSENT_EXCUSED : AttendanceStatus.PRESENT,
        isSubstitute: gvAbsent,
        substituteName: gvAbsent ? teachers[(idx + 5) % teachers.length].fullName : null,
        note: gvAbsent ? "Có GV dạy thay" : null,
        recordedById: kOanh.id,
      });

      if (cls.taId) {
        const isTa01 = cls.taId === tas[0].id;
        const r = rand();
        const taSt: AttendanceStatus = isTa01
          ? d <= 2
            ? AttendanceStatus.ABSENT_UNEXCUSED
            : AttendanceStatus.PRESENT
          : r < 0.86
          ? AttendanceStatus.PRESENT
          : r < 0.93
          ? AttendanceStatus.LATE
          : AttendanceStatus.ABSENT_EXCUSED;
        tsBatch.push({
          monthKey: curMonthKey,
          workDate: wd,
          classId: cls.id,
          personType: "TA",
          targetKey: `TA_${cls.taId}`,
          userId: cls.taId,
          teacherId: null,
          status: taSt,
          isSubstitute: false,
          substituteName: null,
          note: null,
          recordedById: cls.taId,
        });
      }
    }
  }
  await prisma.workTimesheet.createMany({ data: tsBatch, skipDuplicates: true });

  // 12. Thông báo chung + Nhiệm vụ + Cảnh báo + Lịch nghỉ lễ
  await prisma.announcement.create({
    data: {
      title: "Thông báo cập nhật TKB chuẩn & quy trình điểm danh TITAN EDUCATION",
      content:
        "Chào toàn thể 150 Trợ giảng TITAN EDUCATION,\n\n1. Lịch học toàn hệ thống đã được chuẩn hóa theo bảng ca chính thức (IQ 1 buổi/tuần, Lý/Hóa 12 3 buổi/tuần, U7 chiều Thứ 7...).\n2. Vui lòng chấm BTVN theo số lượng bài và cập nhật thẻ Gọi Phụ huynh hàng tháng đúng hạn.\n3. Mã PIN điểm danh họp định kỳ hôm nay là 2468.\n\nTrân trọng,\nPhòng Giáo vụ.",
      priority: "IMPORTANT",
      createdById: vGiau.id,
    },
  });

  const firstClass = createdClasses[0];
  const overdueTask = await prisma.task.create({
    data: {
      title: `Hoàn tất nhập điểm kiểm tra cuối khóa lớp ${firstClass.classCode}`,
      description: "Nhập điểm theo Mẫu 4 phần và kiểm tra lại HS vắng thi.",
      classId: firstClass.id,
      assigneeId: tas[0].id,
      creatorId: mgMap.get("dLinh")!,
      dueAt: new Date(today.getTime() - 24 * 3600 * 1000),
      priority: TaskPriority.HIGH,
      status: TaskStatus.OVERDUE,
      remindedCount: 1,
      lastRemindedAt: new Date(),
    },
  });

  await prisma.warning.create({
    data: {
      targetUserId: tas[0].id,
      issuedById: mgMap.get("dLinh")!,
      taskId: overdueTask.id,
      classId: firstClass.id,
      level: WarningLevel.WARNING,
      title: `Cảnh báo trễ hạn: Nhập điểm lớp ${firstClass.classCode}`,
      message: "Nhiệm vụ đã quá hạn. Vui lòng hoàn tất trong ngày hôm nay.",
      emailSent: true,
    },
  });

  await prisma.holiday.create({
    data: {
      title: "Nghỉ Tết Dương lịch 2027",
      startDate: new Date("2027-01-01"),
      endDate: new Date("2027-01-01"),
      note: "Áp dụng toàn bộ 5 cơ sở TITAN EDUCATION",
    },
  });

  console.log("=== HOÀN TẤT: 4.000 HS, 150 TG, TKB CHUẨN (ĐÃ BỎ MÔN SINH) ===");
  console.log(`Admin: ${admin.email} / Admin@123`);
}

main()
  .catch((e) => {
    console.error("Seed 4000 error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
