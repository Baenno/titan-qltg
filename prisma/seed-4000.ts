import ExcelJS from "exceljs";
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
import { parseClassCode, parseDaysOfWeek, parseTimeRange } from "../src/lib/class-parser";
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

function genName(isMale: boolean) {
  return `${pick(LAST_NAMES)} ${pick(isMale ? MID_M : MID_F)} ${pick(isMale ? FIRST_M : FIRST_F)}`;
}

function toMinutes(hhmm: string | null): number {
  if (!hhmm) return 0;
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

interface BookedSlot {
  classCode: string;
  campusCode: string;
  subjectCode: string;
  shiftCode: string | null;
  days: number[];
  start: number;
  end: number;
}

type TAGroup = "MATH" | "SCIENCE" | "ENGLISH" | "LITERATURE";

function canAssignTAToClass(
  group: TAGroup,
  booked: BookedSlot[],
  cls: {
    campusCode: string;
    subjectCode: string;
    shiftCode: string | null;
    days: number[];
    start: number;
    end: number;
  }
): { ok: boolean; score: number } {
  const sc = cls.subjectCode;
  const isMathSubj = sc === "T" || sc === "C" || sc === "CHUYEN";
  const isSciSubj = sc === "KH" || sc === "L" || sc === "H" || sc === "IQ" || sc === "S";

  // 1. Ràng buộc chuyên môn theo tổ
  if (group === "ENGLISH" && sc !== "E") return { ok: false, score: -1 };
  if (group === "LITERATURE" && sc !== "V") return { ok: false, score: -1 };
  if (group === "MATH" && !isMathSubj && sc !== "IQ") return { ok: false, score: -1 };
  if (group === "SCIENCE" && !isSciSubj) return { ok: false, score: -1 };

  // 2. Ràng buộc định mức số lớp
  if (group === "MATH") {
    const mathCount = booked.filter(
      (b) => b.subjectCode === "T" || b.subjectCode === "C" || b.subjectCode === "CHUYEN"
    ).length;
    const iqCount = booked.filter((b) => b.subjectCode === "IQ").length;
    if (isMathSubj && mathCount >= 3) return { ok: false, score: -1 };
    if (sc === "IQ" && iqCount >= 1) return { ok: false, score: -1 };
  } else if (group === "SCIENCE") {
    if (booked.length >= 6) return { ok: false, score: -1 };
  } else if (group === "ENGLISH") {
    if (booked.length >= 5) return { ok: false, score: -1 };
  } else if (group === "LITERATURE") {
    if (booked.length >= 6) return { ok: false, score: -1 };
  }

  // 3. Ràng buộc cứng: Không trùng ca & Cùng ngày PHẢI cùng 1 cơ sở
  for (const b of booked) {
    for (const d of cls.days) {
      if (b.days.includes(d)) {
        // Khác cơ sở trong cùng 1 ngày -> CẤM
        if (b.campusCode !== cls.campusCode) return { ok: false, score: -1 };
        // Trùng giờ trong cùng 1 ngày -> CẤM
        if (cls.start < b.end && cls.end > b.start) return { ok: false, score: -1 };
      }
    }
  }

  // 4. Điểm ưu tiên ghép ca thực tế:
  //    - Ca A <-> Ca B (+ Ca D) cùng cơ sở
  //    - Ca D <-> Ca F (+ Ca A) cùng cơ sở
  //    - Ưu tiên TG ít lớp hơn để chia đều, nhưng thưởng điểm cao cho ghép cặp A-B / D-F cùng cơ sở
  let score = 50 - booked.length * 10;
  const sh = cls.shiftCode || "";
  const sameCampusBooked = booked.filter((b) => b.campusCode === cls.campusCode);
  if (sameCampusBooked.length > 0) score += 12;

  const hasA = sameCampusBooked.some((b) => b.shiftCode === "A");
  const hasB = sameCampusBooked.some((b) => b.shiftCode === "B");
  const hasD = sameCampusBooked.some((b) => b.shiftCode === "D");
  const hasF = sameCampusBooked.some((b) => b.shiftCode === "F");

  if (sh === "B" && hasA) score += 45;
  if (sh === "A" && hasB) score += 45;
  if (sh === "F" && hasD) score += 45;
  if (sh === "D" && hasF) score += 45;
  if (sh === "D" && hasA && hasB) score += 30;
  if (sh === "A" && hasD && hasF) score += 30;

  return { ok: true, score };
}

async function load610ClassNames(): Promise<string[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile("DuLieu/DanhSachLopHocHK2.xlsx");
  const ws = wb.worksheets[0];
  const names: string[] = [];
  const seen = new Set<string>();
  for (let r = 4; r <= ws.rowCount; r++) {
    const raw = String(ws.getRow(r).getCell(2).value ?? "").trim().replace(/\s+/g, " ");
    if (!raw || raw.toUpperCase() === "LỚP HỌC") continue;
    const key = raw.toUpperCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(raw);
    }
  }
  return names;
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
  console.log("=== KHỞI TẠO 610 LỚP HK2 + 170 TG (QUY TẮC THỰC TẾ) + 4.000 HS ẢO ===");
  const classNames610 = await load610ClassNames();
  console.log(`Đã đọc được ${classNames610.length} mã lớp từ DanhSachLopHocHK2.xlsx`);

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
  const campusList: Array<{ id: string; code: string; name: string }> = [];
  for (const c of campusesDef) {
    const rec = await prisma.campus.create({ data: c });
    campusMap.set(rec.code, rec.id);
    campusList.push(rec);
  }

  // 2. 10 Môn học (gồm Sinh học S cho 2 lớp S12CN, S12CN2)
  const subjectsDef = [
    { code: "T", name: "Toán" },
    { code: "L", name: "Vật Lý" },
    { code: "H", name: "Hóa Học" },
    { code: "E", name: "Tiếng Anh" },
    { code: "IQ", name: "Toán Tư Duy (IQ)" },
    { code: "KH", name: "Khoa Học Tự Nhiên" },
    { code: "V", name: "Ngữ Văn" },
    { code: "S", name: "Sinh Học" },
    { code: "C", name: "Toán Chuyên (PNT)" },
    { code: "CHUYEN", name: "Toán Chuyên / Nâng cao" },
  ];
  const subjectMap = new Map<string, string>();
  for (const s of subjectsDef) {
    const rec = await prisma.subject.create({ data: s });
    subjectMap.set(rec.code, rec.id);
  }

  // 3. 16 Tài khoản Quản trị / Phòng Giáo vụ / Tổ Quản lý / Tư vấn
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

  // 4. Quy tắc ManagerScope (kèm môn Sinh S cho K.Oanh / H.Anh)
  const C = (code: string) => campusMap.get(code)!;
  const S = (code: string) => subjectMap.get(code)!;
  const fourBranches = [C("PNT"), C("XH"), C("DBP"), C("LDH")];

  const koanhHanhRules = (managerId: string) => [
    { managerId, subjectId: S("IQ"), minGrade: 2, maxGrade: 3 },
    { managerId, campusId: C("GV"), subjectId: S("IQ"), minGrade: 4, maxGrade: 5 },
    { managerId, subjectId: S("S") },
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

  // 5. Tạo 170 Trợ giảng ảo chia 4 tổ chuyên môn:
  //    1..100: TG Toán (100) | 101..153: TG KHTN-Lý-Hóa-IQ (53) | 154..163: TG Anh (10) | 164..170: TG Văn (7)
  const taGroups = new Map<string, TAGroup>();
  const taCreateRows = [];
  for (let i = 1; i <= 170; i++) {
    const idx = i < 100 ? String(i).padStart(2, "0") : String(i);
    const pad3 = String(i).padStart(3, "0");
    const group: TAGroup =
      i <= 100 ? "MATH" : i <= 153 ? "SCIENCE" : i <= 163 ? "ENGLISH" : "LITERATURE";
    const majorLabel =
      group === "MATH"
        ? "Sư phạm Toán"
        : group === "SCIENCE"
        ? pick(["Vật lý học", "Hóa học", "Khoa học Tự nhiên"])
        : group === "ENGLISH"
        ? "Ngôn ngữ Anh"
        : "Sư phạm Ngữ Văn";

    const email = `ta${idx}@demo.titan.local`;
    taCreateRows.push({
      email,
      passwordHash: pwTA,
      fullName: `TG.${pad3} ${genName(i % 2 === 1)}`,
      phone: `0901000${pad3}`,
      role: Role.TA,
      mustChangePassword: false,
      birthYear: 2001 + (i % 5),
      university: pick(UNIVERSITIES),
      major: majorLabel,
      permanentAddress: "TP. Hồ Chí Minh (Demo)",
      temporaryAddress: `Quận ${1 + (i % 12)}, TP.HCM (Demo)`,
    });
    taGroups.set(email, group);
  }
  await prisma.user.createMany({ data: taCreateRows });
  const tas = await prisma.user.findMany({
    where: { role: Role.TA },
    select: { id: true, fullName: true, email: true },
    orderBy: { phone: "asc" },
  });

  // Tạo 80 Giáo viên ảo
  const teacherRows = [];
  for (let i = 1; i <= 80; i++) {
    const idx = String(i).padStart(2, "0");
    teacherRows.push({
      fullName: `GV.${idx} ${genName(i % 2 === 0)}`,
      phone: `09020000${idx}`,
      email: `gv${idx}@demo.titan.local`,
    });
  }
  await prisma.teacher.createMany({ data: teacherRows });
  const teachers = await prisma.teacher.findMany({ orderBy: { fullName: "asc" } });

  // 6. Học kỳ hiện tại
  const today = new Date();
  const week1Start = new Date(today);
  const diffMon = today.getDay() === 0 ? -6 : 1 - today.getDay();
  week1Start.setDate(today.getDate() + diffMon - 14);
  week1Start.setHours(0, 0, 0, 0);

  await prisma.academicTerm.create({
    data: {
      name: "Học kỳ 2 (2026-2027)",
      week1StartDate: week1Start,
      totalWeeks: 20,
      isCurrent: true,
    },
  });

  // 7. Tạo đúng 610 lớp từ DanhSachLopHocHK2.xlsx bằng createMany (cực nhanh trên Neon!)
  interface ClassMeta {
    id: string;
    classCode: string;
    campusCode: string;
    subjectCode: string;
    grade: number;
    shiftCode: string | null;
    days: number[];
    startMin: number;
    endMin: number;
    isSmallTarget: boolean;
    taId: string | null;
  }

  const parsedList = classNames610.map((rawCode, i) => {
    const parsed = parseClassCode(rawCode);
    const official = resolveOfficialSchedule(
      parsed.rawCode,
      parsed.subjectCode,
      parsed.grade,
      parsed.shiftCode
    ) ||
      SUBJECT_SHIFT_RULES[parsed.subjectCode]?.A || {
        daysOfWeek: "3 - 5",
        timeRange: "17:45 - 19:15",
      };
    const scheduleDays = parseDaysOfWeek(official.daysOfWeek);
    const { startTime, endTime } = parseTimeRange(official.timeRange);

    const t1 = teachers[i % teachers.length];
    const t2 = i % 7 === 0 && scheduleDays.length >= 2 ? teachers[(i + 13) % teachers.length] : null;
    const rawTeachers = t2
      ? `${t1.fullName} (${scheduleDays[0]}) - ${t2.fullName} (${scheduleDays[1]})`
      : t1.fullName;

    return {
      rawCode: parsed.rawCode,
      campusCode: parsed.campusCode,
      campusId: campusMap.get(parsed.campusCode) || campusMap.get("PNT")!,
      subjectCode: parsed.subjectCode,
      subjectId: subjectMap.get(parsed.subjectCode) || subjectMap.get("T")!,
      grade: parsed.grade,
      shiftCode: parsed.shiftCode,
      sectionNo: parsed.sectionNo,
      isSpecialized: parsed.isSpecialized,
      daysOfWeek: official.daysOfWeek,
      scheduleDays,
      startTime,
      endTime,
      timeRange: official.timeRange,
      rawTeachers,
      t1Id: t1.id,
      t2Id: t2?.id || null,
    };
  });

  await prisma.class.createMany({
    data: parsedList.map((p) => ({
      classCode: p.rawCode,
      campusId: p.campusId,
      subjectId: p.subjectId,
      grade: p.grade,
      shiftCode: p.shiftCode,
      sectionNo: p.sectionNo,
      isSpecialized: p.isSpecialized,
      daysOfWeek: p.daysOfWeek,
      scheduleDays: p.scheduleDays,
      startTime: p.startTime,
      endTime: p.endTime,
      timeRange: p.timeRange,
      rawTeachers: p.rawTeachers,
    })),
  });

  const dbClasses = await prisma.class.findMany({
    select: { id: true, classCode: true },
  });
  const classIdByCode = new Map(dbClasses.map((c) => [c.classCode, c.id]));

  const classTeacherBatch: Array<{ classId: string; teacherId: string; dayLabel: string }> = [];
  const allClasses: ClassMeta[] = [];

  for (let i = 0; i < parsedList.length; i++) {
    const p = parsedList[i];
    const id = classIdByCode.get(p.rawCode)!;
    classTeacherBatch.push({
      classId: id,
      teacherId: p.t1Id,
      dayLabel: p.t2Id ? String(p.scheduleDays[0]) : "",
    });
    if (p.t2Id) {
      classTeacherBatch.push({
        classId: id,
        teacherId: p.t2Id,
        dayLabel: String(p.scheduleDays[1]),
      });
    }

    allClasses.push({
      id,
      classCode: p.rawCode,
      campusCode: p.campusCode,
      subjectCode: p.subjectCode,
      grade: p.grade,
      shiftCode: p.shiftCode,
      days: p.scheduleDays,
      startMin: toMinutes(p.startTime),
      endMin: toMinutes(p.endTime),
      // Đánh dấu ~10% lớp nhỏ (< 10 HS, không gắn TG) trải đều các cơ sở & môn
      isSmallTarget: i % 10 === 9,
      taId: null,
    });
  }
  await prisma.classTeacher.createMany({ data: classTeacherBatch, skipDuplicates: true });

  // 8. Tạo 4.000 Học sinh ảo & Ghi danh vào 610 lớp:
  //    - Mỗi học sinh học nhiều môn cùng khối cùng cơ sở, NHƯNG MỖI MÔN CHỈ TỐI ĐA 1 LỚP
  //      (ngoại lệ: được phép học đồng thời Toán T + Toán Chuyên C/CHUYEN)
  //    - Lớp nhỏ (< 10 HS) chỉ nhận tối đa 7-8 HS; lớp chính nhận >= 15 HS!
  const classesByCampusGrade = new Map<string, ClassMeta[]>();
  const gradesByCampus = new Map<string, number[]>();

  for (const c of allClasses) {
    const k = `${c.campusCode}_${c.grade}`;
    const arr = classesByCampusGrade.get(k) || [];
    arr.push(c);
    classesByCampusGrade.set(k, arr);

    const gArr = gradesByCampus.get(c.campusCode) || [];
    if (!gArr.includes(c.grade)) {
      gArr.push(c.grade);
      gradesByCampus.set(c.campusCode, gArr);
    }
  }

  // Phân bổ 4.000 HS tỷ lệ theo số lớp của từng cơ sở (để lớp nào cũng đủ sĩ số hợp lý!)
  const campusClassCounts = campusesDef.map((cp) => ({
    code: cp.code,
    count: allClasses.filter((c) => c.campusCode === cp.code).length,
  }));
  const totalCls = allClasses.length;
  const studentMeta: Array<{ campusCode: string; grade: number }> = [];
  const studentRows = [];

  let stIdx = 1;
  for (const cc of campusClassCounts) {
    const targetForCampus =
      cc.code === "GV"
        ? 4000 - (stIdx - 1)
        : Math.round((cc.count / totalCls) * 4000);
    const availGrades = gradesByCampus.get(cc.code) || [10];

    // Cân trọng số khối theo số lớp của khối đó tại cơ sở
    const gradeBag: number[] = [];
    for (const g of availGrades) {
      const cnt = (classesByCampusGrade.get(`${cc.code}_${g}`) || []).length;
      for (let w = 0; w < cnt; w++) gradeBag.push(g);
    }

    for (let j = 0; j < targetForCampus && stIdx <= 4000; j++, stIdx++) {
      const grade = gradeBag[j % gradeBag.length];
      const isMale = rand() > 0.49;
      const code = `HS${String(stIdx).padStart(5, "0")}`;
      const school =
        grade <= 5 ? pick(SCHOOLS_PRIMARY) : grade <= 9 ? pick(SCHOOLS_MIDDLE) : pick(SCHOOLS_HIGH);

      studentRows.push({
        studentCode: code,
        fullName: genName(isMale),
        gender: isMale ? "Nam" : "Nữ",
        dateOfBirth: `${String(1 + Math.floor(rand() * 28)).padStart(2, "0")}/${String(1 + Math.floor(rand() * 12)).padStart(2, "0")}/${2026 - grade - 6}`,
        schoolName: school,
        contactName: genName(!isMale),
        contactPhone: `0988${String(100000 + stIdx).slice(-6)}`,
        secondaryPhone:
          rand() > 0.6 ? `0977${String(200000 + stIdx).slice(-6)} (${isMale ? "ba" : "mẹ"})` : null,
        email: `ph${String(stIdx).padStart(5, "0")}@demo.titan.local`,
        currentGrade: grade,
        status: EnrollmentStatus.ACTIVE,
      });
      studentMeta.push({ campusCode: cc.code, grade });
    }
  }

  for (let start = 0; start < studentRows.length; start += 500) {
    await prisma.student.createMany({ data: studentRows.slice(start, start + 500) });
  }

  const dbStudents = await prisma.student.findMany({
    select: { id: true, studentCode: true },
    orderBy: { studentCode: "asc" },
  });

  // Ghi danh từng HS (mỗi môn tối đa 1 lớp; T và C/CHUYEN là 2 khóa môn khác nhau nên học cùng nhau được!)
  const classActiveCount = new Map<string, number>();
  const activeStudentsByClass = new Map<string, string[]>();
  const enrollmentRows: Array<{
    classId: string;
    studentId: string;
    status: EnrollmentStatus;
    statusNote: string | null;
  }> = [];

  let dupSubjectViolations = 0;

  for (let i = 0; i < dbStudents.length; i++) {
    const st = dbStudents[i];
    const meta = studentMeta[i];
    const pool = classesByCampusGrade.get(`${meta.campusCode}_${meta.grade}`) || [];
    if (pool.length === 0) continue;

    // Nhóm lớp trong cùng (cơ sở, khối) theo "nhóm môn không được trùng"
    // Lưu ý: T và C/CHUYEN khác khóa nên 1 HS có thể học cả Toán + Toán Chuyên!
    const bySubject = new Map<string, ClassMeta[]>();
    for (const cls of pool) {
      const subjKey = cls.subjectCode === "C" || cls.subjectCode === "CHUYEN" ? "MATH_SPEC" : cls.subjectCode;
      const list = bySubject.get(subjKey) || [];
      list.push(cls);
      bySubject.set(subjKey, list);
    }

    const subjKeys = Array.from(bySubject.keys());
    const desiredSubjCount = Math.min(subjKeys.length, rand() < 0.25 ? 1 : rand() < 0.7 ? 2 : 3);

    // Chọn các môn sao cho cân bằng (ưu tiên môn đang có lớp thiếu sĩ số)
    subjKeys.sort((a, b) => {
      const minA = Math.min(...(bySubject.get(a) || []).map((c) => classActiveCount.get(c.id) || 0));
      const minB = Math.min(...(bySubject.get(b) || []).map((c) => classActiveCount.get(c.id) || 0));
      return minA - minB;
    });

    const chosenSubjects = new Set<string>();
    for (let k = 0; k < desiredSubjCount; k++) {
      const sk = subjKeys[k];
      if (chosenSubjects.has(sk)) {
        dupSubjectViolations++;
        continue;
      }
      const candidates = bySubject.get(sk) || [];
      // Lọc bỏ lớp nhỏ đã đạt trần 7 HS
      const eligible = candidates.filter((c) => {
        const cur = classActiveCount.get(c.id) || 0;
        return c.isSmallTarget ? cur < 7 : true;
      });
      const pickPool = eligible.length > 0 ? eligible : candidates;
      // Chọn lớp có sĩ số thấp nhất trong môn đó để phân bố đều >= 15 HS cho lớp chính
      pickPool.sort((a, b) => {
        const ca = (classActiveCount.get(a.id) || 0) + (a.isSmallTarget ? 100 : 0);
        const cb = (classActiveCount.get(b.id) || 0) + (b.isSmallTarget ? 100 : 0);
        return ca - cb;
      });

      const chosenClass = pickPool[0];
      chosenSubjects.add(sk);

      const stRand = rand();
      const enStatus: EnrollmentStatus =
        stRand < 0.94 ? "ACTIVE" : stRand < 0.975 ? "PAUSED" : "DROPPED";

      enrollmentRows.push({
        classId: chosenClass.id,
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
        classActiveCount.set(chosenClass.id, (classActiveCount.get(chosenClass.id) || 0) + 1);
        const arr = activeStudentsByClass.get(chosenClass.id) || [];
        arr.push(st.id);
        activeStudentsByClass.set(chosenClass.id, arr);
      }
    }
  }

  for (let start = 0; start < enrollmentRows.length; start += 1000) {
    await prisma.classStudent.createMany({
      data: enrollmentRows.slice(start, start + 1000),
      skipDuplicates: true,
    });
  }

  // 9. Phân công 170 Trợ giảng ảo theo quy tắc thực tế:
  //    - Lớp < 10 HS -> KHÔNG CÓ TG
  //    - Lớp >= 10 HS (ưu tiên lớp >= 15 HS trước!) -> gắn TG theo đúng tổ chuyên môn + ghép cặp A-B / D-F + cùng ngày cùng cơ sở
  const taBooked = new Map<string, BookedSlot[]>();
  const classTABatch: Array<{ classId: string; taId: string; isPrimary: boolean }> = [];

  // Sắp xếp lớp cần gắn TG: ưu tiên lớp >= 15 HS trước, sau đó sắp theo ca A -> B -> D -> F để ghép cặp tối ưu!
  const shiftOrder: Record<string, number> = { A: 1, B: 2, D: 3, F: 4 };
  const classesToAssign = allClasses
    .filter((c) => (classActiveCount.get(c.id) || 0) >= 10)
    .sort((a, b) => {
      const sa = classActiveCount.get(a.id) || 0;
      const sb = classActiveCount.get(b.id) || 0;
      if ((sa >= 15) !== (sb >= 15)) return sa >= 15 ? -1 : 1;
      if (a.campusCode !== b.campusCode) return a.campusCode.localeCompare(b.campusCode);
      return (shiftOrder[a.shiftCode || ""] || 9) - (shiftOrder[b.shiftCode || ""] || 9);
    });

  for (const cls of classesToAssign) {
    let bestTA: { id: string; score: number } | null = null;
    for (const ta of tas) {
      const group = taGroups.get(ta.email)!;
      const booked = taBooked.get(ta.id) || [];
      const check = canAssignTAToClass(group, booked, {
        campusCode: cls.campusCode,
        subjectCode: cls.subjectCode,
        shiftCode: cls.shiftCode,
        days: cls.days,
        start: cls.startMin,
        end: cls.endMin,
      });
      if (check.ok && (!bestTA || check.score > bestTA.score)) {
        bestTA = { id: ta.id, score: check.score };
      }
    }

    if (bestTA) {
      cls.taId = bestTA.id;
      const booked = taBooked.get(bestTA.id) || [];
      booked.push({
        classCode: cls.classCode,
        campusCode: cls.campusCode,
        subjectCode: cls.subjectCode,
        shiftCode: cls.shiftCode,
        days: cls.days,
        start: cls.startMin,
        end: cls.endMin,
      });
      taBooked.set(bestTA.id, booked);
      classTABatch.push({ classId: cls.id, taId: bestTA.id, isPrimary: true });
    }
  }

  await prisma.classTA.createMany({ data: classTABatch, skipDuplicates: true });

  // Thống kê kiểm tra chéo (Self-verification)
  const under10Count = allClasses.filter((c) => (classActiveCount.get(c.id) || 0) < 10).length;
  const gte15Count = allClasses.filter((c) => (classActiveCount.get(c.id) || 0) >= 15).length;
  const gte15WithTA = allClasses.filter(
    (c) => (classActiveCount.get(c.id) || 0) >= 15 && c.taId !== null
  ).length;
  const noTACount = allClasses.filter((c) => c.taId === null).length;

  console.log(`Tổng lớp: ${allClasses.length} | Tổng ghi danh: ${enrollmentRows.length} (0 trùng môn: ${dupSubjectViolations === 0})`);
  console.log(`Lớp < 10 HS (không TG): ${under10Count} | Lớp >= 15 HS có TG: ${gte15WithTA}/${gte15Count} | Tổng lớp chưa có TG: ${noTACount}`);

  // 10. Kho 4 Biểu mẫu điểm thi chuẩn + Đợt Gọi PH hàng tháng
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
      note: "Trao đổi chuyên cần, tình hình BTVN và điểm kiểm tra tháng vừa qua với Ba/Mẹ học sinh.",
      createdById: vGiau.id,
    },
  });

  // 11. Dữ liệu Điểm danh + BTVN đếm số bài + Điểm thi cho 15 lớp có TG (gồm lớp của ta01)
  const ta01Classes = allClasses.filter((c) => c.taId === tas[0].id);
  const sampleActivityClasses = [
    ...ta01Classes,
    ...allClasses.filter((c) => c.taId && c.taId !== tas[0].id).slice(0, 12),
  ];

  const attBatch = [];
  const hwBatch = [];
  const scoreBatch = [];

  for (const cls of sampleActivityClasses) {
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
          title: "Thi Cuối khóa Học kỳ II (Mẫu 4 phần)",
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

  // 12. Lịch họp 2 tuần/lần + Báo cáo họp 170 TG + Chấm công + Thông báo + Cảnh báo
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
  for (let idx = 0; idx < sampleActivityClasses.length; idx++) {
    const cls = sampleActivityClasses[idx];
    const tId = teachers[idx % teachers.length].id;
    for (let d = 1; d <= 4; d++) {
      const wd = new Date(today.getFullYear(), today.getMonth(), Math.max(1, today.getDate() - d * 2), 12, 0, 0, 0);
      if (wd.toISOString().slice(0, 7) !== curMonthKey) continue;
      const gvAbsent = idx % 6 === 0 && d === 1;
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

  await prisma.announcement.create({
    data: {
      title: "Thông báo vận hành HK2 TITAN EDUCATION (610 lớp — 170 Trợ giảng — 4.000 HS)",
      content:
        "Chào toàn thể 170 Trợ giảng TITAN EDUCATION,\n\n1. Lịch học toàn bộ 610 lớp HK2 đã được chuẩn hóa 100% theo quy tắc ca học chính thức.\n2. Vui lòng chấm công ca làm việc mỗi ngày, nhập BTVN theo số lượng bài và hoàn tất thẻ Gọi Phụ huynh hàng tháng.\n3. Mã PIN điểm danh họp định kỳ hôm nay là 2468.\n\nTrân trọng,\nPhòng Giáo vụ.",
      priority: "IMPORTANT",
      createdById: vGiau.id,
    },
  });

  const targetClass = ta01Classes[0] || allClasses[0];
  const overdueTask = await prisma.task.create({
    data: {
      title: `Hoàn tất nhập điểm cuối khóa lớp ${targetClass.classCode}`,
      description: "Nhập điểm theo Mẫu 4 phần và kiểm tra lại HS vắng thi.",
      classId: targetClass.id,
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
      classId: targetClass.id,
      level: WarningLevel.WARNING,
      title: `Cảnh báo trễ hạn: Nhập điểm lớp ${targetClass.classCode}`,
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

  console.log("=== HOÀN TẤT 100%: 610 LỚP + 170 TG + 4.000 HS ẢO ===");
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
