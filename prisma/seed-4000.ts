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

const prisma = new PrismaClient();

// Bộ sinh số giả ngẫu nhiên ổn định (100% dữ liệu ảo, không dùng bất kỳ dữ liệu thật nào)
let seedVal = 20261230;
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
const MAJORS = ["Sư phạm Toán", "Toán ứng dụng", "Vật lý học", "Hóa học", "Sinh học", "Ngôn ngữ Anh"];

const SCHEDULES = [
  { days: "2 - 4 - 6", time: "17:45 - 19:15", shift: "A" },
  { days: "3 - 5 - 7", time: "17:45 - 19:15", shift: "B" },
  { days: "2 - 4", time: "19:15 - 20:45", shift: "D" },
  { days: "3 - 5", time: "17:45 - 19:15", shift: "F" },
  { days: "7", time: "13:30 - 17:30", shift: "U7" },
  { days: "7", time: "15:00 - 17:00", shift: "P" },
  { days: "CN", time: "09:00 - 11:00", shift: "CN_S" },
  { days: "CN", time: "14:00 - 16:00", shift: "PCN" },
];

function genName(isMale: boolean) {
  return `${pick(LAST_NAMES)} ${pick(isMale ? MID_M : MID_F)} ${pick(isMale ? FIRST_M : FIRST_F)}`;
}

async function wipeAllData() {
  console.log("Đang xóa sạch toàn bộ dữ liệu cũ...");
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
  console.log("=== KHỞI TẠO BỘ DỮ LIỆU GIẢ ĐỊNH 4.000 HỌC SINH (100% ẢO) - TITAN EDUCATION ===");
  await wipeAllData();

  const hash = (pw: string) => bcrypt.hashSync(pw, 10);
  const pwAdmin = hash("Admin@123");
  const pwGiaovu = hash("Giaovu@123");
  const pwQuanly = hash("Quanly@123");
  const pwTuvan = hash("Tuvan@123");
  const pwTA = hash("Trogiang@123");

  // 1. Tạo 5 Cơ sở
  const campusesDef = [
    { code: "PNT", name: "Phạm Ngọc Thạch (TSC)", classPrefix: "", minGrade: 1, maxGrade: 9 },
    { code: "DBP", name: "Điện Biên Phủ", classPrefix: "", minGrade: 10, maxGrade: 12 },
    { code: "XH", name: "Xuân Hồng", classPrefix: "1", minGrade: 1, maxGrade: 12 },
    { code: "LDH", name: "Lê Đại Hành", classPrefix: "2", minGrade: 1, maxGrade: 12 },
    { code: "GV", name: "Gò Vấp", classPrefix: "3", minGrade: 1, maxGrade: 12 },
  ];
  const campusMap = new Map<string, string>();
  const campusList: Array<{ id: string; code: string; name: string; classPrefix: string; minGrade: number; maxGrade: number }> = [];
  for (const c of campusesDef) {
    const rec = await prisma.campus.create({ data: c });
    campusMap.set(rec.code, rec.id);
    campusList.push(rec);
  }

  // 2. Tạo 10 Môn học
  const subjectsDef = [
    { code: "T", name: "Toán" },
    { code: "L", name: "Vật Lý" },
    { code: "H", name: "Hóa Học" },
    { code: "E", name: "Tiếng Anh" },
    { code: "IQ", name: "Toán Tư Duy (IQ)" },
    { code: "KH", name: "Khoa Học Tự Nhiên" },
    { code: "SH", name: "Sinh Học" },
    { code: "V", name: "Ngữ Văn" },
    { code: "C", name: "Toán Chuyên (PNT)" },
    { code: "CHUYEN", name: "Toán Chuyên / Nâng cao" },
  ];
  const subjectMap = new Map<string, string>();
  for (const s of subjectsDef) {
    const rec = await prisma.subject.create({ data: s });
    subjectMap.set(rec.code, rec.id);
  }

  // 3. Tạo 16 Tài khoản Quản trị / Giáo vụ / Tổ Quản lý / Tư vấn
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

  // 3 Phòng Giáo vụ: V.Giau, K.Oanh, H.Anh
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

  // 7 Tổ Quản lý: Đ.Linh, M.Nhân, P.Thao, P.Thuy, N.Sang, T.Dieu, A.Tuan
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

  // 5 Tài khoản Tư vấn cơ sở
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

  // 4. Thiết lập chính xác 100% quy tắc Phân công Quản lý (ManagerScope)
  const C = (code: string) => campusMap.get(code)!;
  const S = (code: string) => subjectMap.get(code)!;

  const koanhHanhRules = (managerId: string) => [
    // IQ lớp 2, lớp 3 tất cả cơ sở
    { managerId, subjectId: S("IQ"), minGrade: 2, maxGrade: 3 },
    // IQ lớp 4, lớp 5 chi nhánh Gò Vấp
    { managerId, campusId: C("GV"), subjectId: S("IQ"), minGrade: 4, maxGrade: 5 },
    // Sinh học tất cả cơ sở
    { managerId, subjectId: S("SH") },
    // Anh văn tất cả cơ sở
    { managerId, subjectId: S("E") },
    // KHTN, Lý, Hóa chi nhánh Gò Vấp
    { managerId, campusId: C("GV"), subjectId: S("KH") },
    { managerId, campusId: C("GV"), subjectId: S("L") },
    { managerId, campusId: C("GV"), subjectId: S("H") },
    // Lớp không có trợ giảng tất cả cơ sở
    { managerId, onlyNoTA: true },
  ];

  const fourBranches = [C("PNT"), C("XH"), C("DBP"), C("LDH")];

  await prisma.managerScope.createMany({
    data: [
      ...koanhHanhRules(kOanh.id),
      ...koanhHanhRules(hAnh.id),
      // Đ.Linh: Toán 6-12 Xuân Hồng + Toán Chuyên/Nâng cao 6-12 Gò Vấp
      { managerId: mgMap.get("dLinh")!, campusId: C("XH"), subjectId: S("T"), minGrade: 6, maxGrade: 12 },
      { managerId: mgMap.get("dLinh")!, campusId: C("XH"), subjectId: S("CHUYEN"), minGrade: 6, maxGrade: 12 },
      { managerId: mgMap.get("dLinh")!, campusId: C("GV"), subjectId: S("CHUYEN"), minGrade: 6, maxGrade: 12, onlySpecialized: true },
      // M.Nhân: KHTN 6 & 9, Vật lý 10-12 tại PNT, XH, DBP, LDH
      ...fourBranches.map((cid) => ({ managerId: mgMap.get("mNhan")!, campusId: cid, subjectId: S("KH"), minGrade: 6, maxGrade: 6 })),
      ...fourBranches.map((cid) => ({ managerId: mgMap.get("mNhan")!, campusId: cid, subjectId: S("KH"), minGrade: 9, maxGrade: 9 })),
      ...fourBranches.map((cid) => ({ managerId: mgMap.get("mNhan")!, campusId: cid, subjectId: S("L"), minGrade: 10, maxGrade: 12 })),
      // P.Thao: Toán 6, 7 Phạm Ngọc Thạch
      { managerId: mgMap.get("pThao")!, campusId: C("PNT"), subjectId: S("T"), minGrade: 6, maxGrade: 7 },
      { managerId: mgMap.get("pThao")!, campusId: C("PNT"), subjectId: S("C"), minGrade: 6, maxGrade: 7 },
      // P.Thuy: KHTN 7, 8 và Hóa 10-12 tại PNT, XH, DBP, LDH
      ...fourBranches.map((cid) => ({ managerId: mgMap.get("pThuy")!, campusId: cid, subjectId: S("KH"), minGrade: 7, maxGrade: 8 })),
      ...fourBranches.map((cid) => ({ managerId: mgMap.get("pThuy")!, campusId: cid, subjectId: S("H"), minGrade: 10, maxGrade: 12 })),
      // N.Sang: Toán 9 PNT và Toán 12 DBP
      { managerId: mgMap.get("nSang")!, campusId: C("PNT"), subjectId: S("T"), minGrade: 9, maxGrade: 9 },
      { managerId: mgMap.get("nSang")!, campusId: C("PNT"), subjectId: S("C"), minGrade: 9, maxGrade: 9 },
      { managerId: mgMap.get("nSang")!, campusId: C("DBP"), subjectId: S("T"), minGrade: 12, maxGrade: 12 },
      { managerId: mgMap.get("nSang")!, campusId: C("DBP"), subjectId: S("CHUYEN"), minGrade: 12, maxGrade: 12 },
      // T.Dieu: Toán 8 PNT, Toán IQ 4-5 & Toán 6-12 Lê Đại Hành
      { managerId: mgMap.get("tDieu")!, campusId: C("PNT"), subjectId: S("T"), minGrade: 8, maxGrade: 8 },
      { managerId: mgMap.get("tDieu")!, campusId: C("PNT"), subjectId: S("C"), minGrade: 8, maxGrade: 8 },
      { managerId: mgMap.get("tDieu")!, campusId: C("LDH"), subjectId: S("IQ"), minGrade: 4, maxGrade: 5 },
      { managerId: mgMap.get("tDieu")!, campusId: C("LDH"), subjectId: S("T"), minGrade: 6, maxGrade: 12 },
      { managerId: mgMap.get("tDieu")!, campusId: C("LDH"), subjectId: S("CHUYEN"), minGrade: 6, maxGrade: 12 },
      // A.Tuan: Toán 10, 11 DBP và Toán IQ 4, 5 Phạm Ngọc Thạch (TSC)
      { managerId: mgMap.get("aTuan")!, campusId: C("DBP"), subjectId: S("T"), minGrade: 10, maxGrade: 11 },
      { managerId: mgMap.get("aTuan")!, campusId: C("DBP"), subjectId: S("CHUYEN"), minGrade: 10, maxGrade: 11 },
      { managerId: mgMap.get("aTuan")!, campusId: C("PNT"), subjectId: S("IQ"), minGrade: 4, maxGrade: 5 },
      // 5 Tư vấn cơ sở
      ...tvScopes,
    ],
  });

  // 5. Tạo 40 Trợ giảng ảo & 40 Giáo viên ảo (100% ngẫu nhiên)
  const tas: Array<{ id: string; fullName: string; email: string }> = [];
  for (let i = 1; i <= 40; i++) {
    const idx = String(i).padStart(2, "0");
    const u = await prisma.user.create({
      data: {
        email: `ta${idx}@demo.titan.local`,
        passwordHash: pwTA,
        fullName: `TG.${idx} ${genName(i % 2 === 1)}`,
        phone: `09010000${idx}`,
        role: Role.TA,
        mustChangePassword: false,
        birthYear: 2002 + (i % 4),
        university: pick(UNIVERSITIES),
        major: pick(MAJORS),
        permanentAddress: "TP. Hồ Chí Minh (Demo)",
        temporaryAddress: "TP. Hồ Chí Minh (Demo)",
      },
    });
    tas.push({ id: u.id, fullName: u.fullName, email: u.email });
  }

  const teachers: Array<{ id: string; fullName: string }> = [];
  for (let i = 1; i <= 40; i++) {
    const idx = String(i).padStart(2, "0");
    const t = await prisma.teacher.create({
      data: {
        fullName: `GV.${idx} ${genName(i % 2 === 0)}`,
        phone: `09020000${idx}`,
        email: `gv${idx}@demo.titan.local`,
      },
    });
    teachers.push({ id: t.id, fullName: t.fullName });
  }

  // 6. Tạo Học kỳ hiện tại (Tuần 1 cách đây 2 tuần)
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

  // 7. Tạo ~190 Lớp học ảo phủ đủ 5 cơ sở, mọi khối/môn trong bảng phân công,
  //    và đảm bảo MỖI cơ sở + MỖI thành viên Tổ Quản lý đều có lớp KHÔNG CÓ TRỢ GIẢNG!
  interface ClassSpec {
    campusCode: string;
    subjectCode: string;
    grade: number;
    isSpecialized: boolean;
    noTA: boolean;
    section: number;
  }

  const specs: ClassSpec[] = [];
  const addClass = (
    campusCode: string,
    subjectCode: string,
    grade: number,
    opts?: { spec?: boolean; noTA?: boolean; count?: number }
  ) => {
    const cnt = opts?.count ?? 1;
    for (let s = 1; s <= cnt; s++) {
      specs.push({
        campusCode,
        subjectCode,
        grade,
        isSpecialized: Boolean(opts?.spec || subjectCode === "C" || subjectCode === "CHUYEN"),
        noTA: Boolean(opts?.noTA && s === cnt),
        section: s,
      });
    }
  };

  // --- Phạm Ngọc Thạch (PNT: Khối 1–9) ---
  addClass("PNT", "IQ", 2, { count: 2 });
  addClass("PNT", "IQ", 3, { count: 2 });
  addClass("PNT", "IQ", 4, { count: 2, noTA: true }); // A.Tuan có lớp không TG
  addClass("PNT", "IQ", 5, { count: 2 });
  addClass("PNT", "T", 6, { count: 3, noTA: true });  // P.Thao có lớp không TG
  addClass("PNT", "T", 7, { count: 3 });
  addClass("PNT", "C", 7, { spec: true });
  addClass("PNT", "T", 8, { count: 3, noTA: true });  // T.Dieu có lớp không TG
  addClass("PNT", "T", 9, { count: 3, noTA: true });  // N.Sang có lớp không TG
  addClass("PNT", "C", 9, { spec: true });
  addClass("PNT", "KH", 6, { count: 2, noTA: true }); // M.Nhân có lớp không TG
  addClass("PNT", "KH", 7, { count: 2, noTA: true }); // P.Thuy có lớp không TG
  addClass("PNT", "KH", 8, { count: 2 });
  addClass("PNT", "KH", 9, { count: 2 });
  addClass("PNT", "E", 6, { count: 2 });
  addClass("PNT", "E", 8, { count: 2 });
  addClass("PNT", "E", 9, { spec: true });
  addClass("PNT", "V", 8, { count: 2 });
  addClass("PNT", "SH", 8, { count: 1 });
  addClass("PNT", "SH", 9, { count: 1 });

  // --- Điện Biên Phủ (DBP: Khối 10–12) ---
  addClass("DBP", "T", 10, { count: 4, noTA: true }); // A.Tuan có lớp không TG
  addClass("DBP", "CHUYEN", 10, { spec: true });
  addClass("DBP", "T", 11, { count: 4 });
  addClass("DBP", "T", 12, { count: 4, noTA: true }); // N.Sang có lớp không TG
  addClass("DBP", "L", 10, { count: 3 });
  addClass("DBP", "L", 11, { count: 3, noTA: true }); // M.Nhân có lớp không TG
  addClass("DBP", "L", 12, { count: 3 });
  addClass("DBP", "H", 10, { count: 3 });
  addClass("DBP", "H", 11, { count: 3, noTA: true }); // P.Thuy có lớp không TG
  addClass("DBP", "H", 12, { count: 3 });
  addClass("DBP", "E", 10, { count: 2 });
  addClass("DBP", "E", 11, { count: 2 });
  addClass("DBP", "E", 12, { count: 2 });
  addClass("DBP", "SH", 10, { count: 2 });
  addClass("DBP", "SH", 12, { count: 2 });
  addClass("DBP", "V", 12, { count: 2 });

  // --- Xuân Hồng (XH: Khối 1–12) ---
  addClass("XH", "IQ", 2, { count: 1 });
  addClass("XH", "IQ", 3, { count: 2 });
  addClass("XH", "IQ", 4, { count: 2 });
  addClass("XH", "IQ", 5, { count: 1 });
  for (const g of [6, 7, 8, 9, 10, 11, 12]) {
    addClass("XH", "T", g, { count: 2, noTA: g === 8 }); // Đ.Linh có lớp không TG
  }
  addClass("XH", "CHUYEN", 6, { spec: true });
  addClass("XH", "KH", 6, { count: 2 });
  addClass("XH", "KH", 7, { count: 2 });
  addClass("XH", "KH", 8, { count: 2 });
  addClass("XH", "KH", 9, { count: 2 });
  addClass("XH", "L", 10, { count: 2 });
  addClass("XH", "L", 11, { count: 2 });
  addClass("XH", "L", 12, { count: 2 });
  addClass("XH", "H", 10, { count: 2 });
  addClass("XH", "H", 11, { count: 2 });
  addClass("XH", "H", 12, { count: 2, noTA: true });
  addClass("XH", "E", 7, { count: 2 });
  addClass("XH", "E", 10, { count: 2 });
  addClass("XH", "SH", 11, { count: 2 });

  // --- Lê Đại Hành (LDH: Khối 1–12) ---
  addClass("LDH", "IQ", 2, { count: 1 });
  addClass("LDH", "IQ", 3, { count: 2 });
  addClass("LDH", "IQ", 4, { count: 2 });
  addClass("LDH", "IQ", 5, { count: 2, noTA: true }); // T.Dieu có lớp không TG
  for (const g of [6, 7, 8, 9, 10, 11, 12]) {
    addClass("LDH", "T", g, { count: 2, noTA: g === 10 });
  }
  addClass("LDH", "CHUYEN", 6, { spec: true });
  addClass("LDH", "KH", 6, { count: 2 });
  addClass("LDH", "KH", 7, { count: 2 });
  addClass("LDH", "KH", 8, { count: 2 });
  addClass("LDH", "KH", 9, { count: 2 });
  addClass("LDH", "L", 10, { count: 2 });
  addClass("LDH", "L", 11, { count: 2 });
  addClass("LDH", "L", 12, { count: 2 });
  addClass("LDH", "H", 10, { count: 2 });
  addClass("LDH", "H", 11, { count: 2 });
  addClass("LDH", "H", 12, { count: 2 });
  addClass("LDH", "E", 9, { count: 2 });
  addClass("LDH", "E", 11, { count: 2 });
  addClass("LDH", "SH", 10, { count: 1 });

  // --- Gò Vấp (GV: Khối 1–12) ---
  addClass("GV", "IQ", 2, { count: 1 });
  addClass("GV", "IQ", 3, { count: 2 });
  addClass("GV", "IQ", 4, { count: 2 });
  addClass("GV", "IQ", 5, { count: 2, noTA: true }); // K.Oanh / H.Anh có lớp không TG
  for (const g of [6, 7, 8, 9, 10, 11, 12]) {
    addClass("GV", "T", g, { count: 2 });
  }
  addClass("GV", "CHUYEN", 6, { spec: true, noTA: true }); // Đ.Linh có lớp Chuyên GV không TG
  addClass("GV", "CHUYEN", 9, { spec: true });
  addClass("GV", "CHUYEN", 10, { spec: true });
  addClass("GV", "KH", 6, { count: 2 });
  addClass("GV", "KH", 7, { count: 2 });
  addClass("GV", "KH", 8, { count: 2 });
  addClass("GV", "KH", 9, { count: 2, noTA: true });
  addClass("GV", "L", 10, { count: 2 });
  addClass("GV", "L", 11, { count: 2 });
  addClass("GV", "L", 12, { count: 2 });
  addClass("GV", "H", 10, { count: 2 });
  addClass("GV", "H", 11, { count: 2 });
  addClass("GV", "H", 12, { count: 2 });
  addClass("GV", "E", 9, { count: 2 });
  addClass("GV", "E", 12, { count: 2 });
  addClass("GV", "SH", 11, { count: 2 });

  const createdClasses: Array<{
    id: string;
    classCode: string;
    campusCode: string;
    grade: number;
    taId: string | null;
  }> = [];

  const usedCodes = new Set<string>();
  let taCursor = 0;

  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const campus = campusList.find((c) => c.code === sp.campusCode)!;
    const sched = SCHEDULES[i % SCHEDULES.length];

    // Sinh mã lớp chuẩn TITAN
    let code = "";
    if (sp.subjectCode === "C") {
      code = `${sp.grade}C${sp.section}`;
    } else if (sp.subjectCode === "CHUYEN") {
      code = campus.classPrefix
        ? `${campus.classPrefix}_${sp.grade} CHUYÊN${sp.section > 1 ? ` ${sp.section}` : ""}`
        : `${sp.grade} CHUYÊN${sp.section > 1 ? ` ${sp.section}` : ""}`;
    } else if (sp.isSpecialized) {
      code = `${campus.classPrefix}${sp.subjectCode}${sp.grade} CHUYÊN`;
    } else {
      // Nếu mã ca kết thúc bằng chữ số (như U7) thì số thứ tự dùng dấu chấm: U7.1, U7.2
      const sep = /\d$/.test(sched.shift) ? "." : "";
      code = `${campus.classPrefix}${sp.subjectCode}${sp.grade}${sched.shift}${sep}${sp.section}`;
    }
    while (usedCodes.has(code)) {
      code = `${code}.${Math.floor(rand() * 9) + 1}`;
    }
    usedCodes.add(code);

    const t1 = teachers[i % teachers.length];
    const t2 = i % 5 === 0 ? teachers[(i + 7) % teachers.length] : null;
    const rawTeachers = t2 ? `${t1.fullName} (3) - ${t2.fullName} (5)` : t1.fullName;

    const scheduleDays = parseDaysOfWeek(sched.days);
    const { startTime, endTime } = parseTimeRange(sched.time);

    const cls = await prisma.class.create({
      data: {
        classCode: code,
        campusId: campus.id,
        subjectId: S(sp.subjectCode),
        grade: sp.grade,
        shiftCode: sp.isSpecialized ? null : sched.shift,
        sectionNo: String(sp.section),
        isSpecialized: sp.isSpecialized,
        daysOfWeek: sched.days,
        scheduleDays,
        startTime,
        endTime,
        timeRange: sched.time,
        rawTeachers,
      },
    });

    await prisma.classTeacher.create({
      data: { classId: cls.id, teacherId: t1.id, dayLabel: t2 ? "3" : "" },
    });
    if (t2) {
      await prisma.classTeacher.create({
        data: { classId: cls.id, teacherId: t2.id, dayLabel: "5" },
      });
    }

    let taId: string | null = null;
    if (!sp.noTA) {
      taId = tas[taCursor % tas.length].id;
      taCursor++;
      await prisma.classTA.create({
        data: { classId: cls.id, taId, isPrimary: true },
      });
    }

    createdClasses.push({
      id: cls.id,
      classCode: cls.classCode,
      campusCode: sp.campusCode,
      grade: sp.grade,
      taId,
    });
  }

  console.log(`Đã tạo ${createdClasses.length} lớp học (trong đó ${createdClasses.filter((c) => !c.taId).length} lớp chưa có Trợ giảng).`);

  // Nhóm lớp theo (campusCode, grade) để ghép 4.000 HS học 1–3 môn cùng cấp lớp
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

  // 8. Tạo 4.000 Học sinh ảo (800 HS / cơ sở) bằng batch createMany cho tốc độ cực nhanh
  const TOTAL_STUDENTS = 4000;
  const studentRows: Array<{
    studentCode: string;
    fullName: string;
    gender: string;
    dateOfBirth: string;
    schoolName: string;
    contactName: string;
    contactPhone: string;
    secondaryPhone: string | null;
    email: string;
    currentGrade: number;
    status: EnrollmentStatus;
  }> = [];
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
      secondaryPhone: rand() > 0.65 ? `0977${String(200000 + i).slice(-6)} (${isMale ? "ba" : "mẹ"})` : null,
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

  // Ghi danh 4.000 HS vào 1–3 môn cùng cấp lớp tại cơ sở tương ứng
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

    // 45% học 1 môn, 35% học 2 môn, 20% học 3 môn cùng cấp lớp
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

  // 9. Tạo Điểm danh, BTVN & Điểm thi (Xếp hạng lớp) cho 20 lớp tiêu biểu (nhanh + nhẹ cho Neon)
  const sampleClassesForActivity = createdClasses.slice(0, 20);
  const attBatch: Array<{
    sessionId: string;
    studentId: string;
    status: AttendanceStatus;
    lateMinutes: number | null;
    note: string | null;
    recordedById: string | null;
  }> = [];
  const hwBatch: Array<{
    sessionId: string;
    studentId: string;
    status: HomeworkStatus;
    recordedById: string | null;
  }> = [];
  const scoreBatch: Array<{
    examId: string;
    studentId: string;
    score: number | null;
    isAbsent: boolean;
    recordedById: string | null;
  }> = [];

  for (const cls of sampleClassesForActivity) {
    const sIds = activeStudentsByClass.get(cls.id) || [];
    if (sIds.length === 0) continue;

    // 2 buổi điểm danh gần đây
    for (let b = 1; b <= 2; b++) {
      const dt = new Date(today.getTime() - b * 3 * 24 * 3600 * 1000);
      dt.setHours(17, 45, 0, 0);
      const sess = await prisma.classSession.create({
        data: {
          classId: cls.id,
          sessionDate: dt,
          taId: cls.taId,
          status: SessionStatus.COMPLETED,
          topic: `Bài học chuyên đề tuần ${3 - b}`,
        },
      });
      for (const sid of sIds) {
        const r = rand();
        const attSt: AttendanceStatus =
          r < 0.8 ? "PRESENT" : r < 0.9 ? "LATE" : r < 0.96 ? "ABSENT_EXCUSED" : "ABSENT_UNEXCUSED";
        attBatch.push({
          sessionId: sess.id,
          studentId: sid,
          status: attSt,
          lateMinutes: attSt === "LATE" ? pick([5, 10, 15, 20]) : null,
          note: attSt === "ABSENT_EXCUSED" ? "Phụ huynh xin phép" : null,
          recordedById: cls.taId || kOanh.id,
        });
        hwBatch.push({
          sessionId: sess.id,
          studentId: sid,
          status: r < 0.78 ? "COMPLETED" : r < 0.93 ? "INCOMPLETE" : "NOT_DONE",
          recordedById: cls.taId || kOanh.id,
        });
      }
    }

    // 2 Bài kiểm tra có điểm để xem ĐTB & Xếp hạng lớp
    for (const [eIdx, title] of ["Kiểm tra định kỳ 1", "Kiểm tra giữa học kỳ"].entries()) {
      const ex = await prisma.exam.create({
        data: {
          classId: cls.id,
          title,
          examDate: new Date(today.getTime() - (2 - eIdx) * 10 * 24 * 3600 * 1000),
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

  // 10. Lịch họp định kỳ 2 tuần/lần + Báo cáo họp 40 TG
  const campusIds = campusList.map((c) => c.id);
  const meetingOffsets = [-28, -14, 0, 14];
  const meetAttBatch: Array<{
    meetingId: string;
    userId: string;
    campusId: string;
    status: AttendanceStatus;
    lateMinutes: number | null;
    checkedInAt: Date | null;
    recordedById: string;
  }> = [];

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
          r < 0.76 ? "PRESENT" : r < 0.88 ? "LATE" : r < 0.95 ? "ABSENT_EXCUSED" : "ABSENT_UNEXCUSED";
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

  // 11. Thông báo chung + Nhiệm vụ + Cảnh báo + Lịch nghỉ lễ
  await prisma.announcement.create({
    data: {
      title: "Thông báo vận hành hệ thống TITAN EDUCATION (Bản thử nghiệm 4.000 HS ảo)",
      content:
        "Chào toàn thể nhân sự & Trợ giảng,\n\n1. Điểm danh học sinh được chọn theo Tuần học và có thể chỉnh sửa lại nếu học sinh đi trễ.\n2. Lịch họp định kỳ diễn ra 2 tuần/lần (mã PIN kỳ hôm nay: 2468).\n3. Các lớp chưa có Trợ giảng được tổng hợp tự động để Phòng Giáo vụ & Tổ Quản lý theo dõi.\n\nTrân trọng,\nPhòng Giáo vụ TITAN EDUCATION.",
      priority: "IMPORTANT",
      createdById: vGiau.id,
    },
  });

  const firstClass = createdClasses[0];
  const overdueTask = await prisma.task.create({
    data: {
      title: `Hoàn tất nhập điểm kiểm tra giữa kỳ lớp ${firstClass.classCode}`,
      description: "Kiểm tra lại danh sách vắng thi và cập nhật nhận xét.",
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

  await prisma.task.create({
    data: {
      title: `Tổng hợp học sinh thiếu BTVN tuần này lớp ${createdClasses[1].classCode}`,
      classId: createdClasses[1].id,
      assigneeId: tas[0].id,
      creatorId: kOanh.id,
      dueAt: new Date(today.getTime() + 48 * 3600 * 1000),
      priority: TaskPriority.MEDIUM,
      status: TaskStatus.PENDING,
    },
  });

  await prisma.warning.create({
    data: {
      targetUserId: tas[0].id,
      issuedById: mgMap.get("dLinh")!,
      taskId: overdueTask.id,
      classId: firstClass.id,
      level: WarningLevel.WARNING,
      title: `Cảnh báo trễ hạn: Nhập điểm giữa kỳ lớp ${firstClass.classCode}`,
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

  // 12. Cài đặt ngưỡng % cảnh báo vắng TG + Dữ liệu chấm công mẫu tháng hiện tại (GV & TG)
  await prisma.systemSetting.createMany({
    data: [
      { key: "TA_MAX_OVERALL_ABSENCE_PCT", value: "10" },
      { key: "TA_MAX_CLASS_ABSENCE_PCT", value: "15" },
    ],
  });

  const curMonthKey = today.toISOString().slice(0, 7);
  const tsBatch: Array<{
    monthKey: string;
    workDate: Date;
    classId: string;
    personType: string;
    targetKey: string;
    userId: string | null;
    teacherId: string | null;
    status: AttendanceStatus;
    isSubstitute: boolean;
    substituteName: string | null;
    note: string | null;
    recordedById: string;
  }> = [];

  for (let idx = 0; idx < 30; idx++) {
    const cls = createdClasses[idx];
    if (!cls) continue;
    const tId = teachers[idx % teachers.length].id;
    for (let d = 1; d <= 5; d++) {
      const wd = new Date(today.getFullYear(), today.getMonth(), Math.max(1, today.getDate() - d * 2), 12, 0, 0, 0);
      if (wd.toISOString().slice(0, 7) !== curMonthKey) continue;

      // Chấm công Giáo viên (có vài ca dạy thay)
      const gvAbsent = idx % 7 === 0 && d === 1;
      tsBatch.push({
        monthKey: curMonthKey,
        workDate: wd,
        classId: cls.id,
        personType: "TEACHER",
        targetKey: `TEACHER_${tId}`,
        userId: null,
        teacherId: tId,
        status: gvAbsent ? "ABSENT_EXCUSED" : "PRESENT",
        isSubstitute: gvAbsent,
        substituteName: gvAbsent ? teachers[(idx + 3) % teachers.length].fullName : null,
        note: gvAbsent ? "GV bận đột xuất, có GV dạy thay" : null,
        recordedById: kOanh.id,
      });

      // Chấm công Trợ giảng (riêng ta01 cho vắng 2/5 ca để hiện cảnh báo vượt % vắng khi đăng nhập!)
      if (cls.taId) {
        const isTa01 = cls.taId === tas[0].id;
        const r = rand();
        const taStatus: AttendanceStatus = isTa01
          ? d <= 2
            ? "ABSENT_UNEXCUSED"
            : "PRESENT"
          : r < 0.85
          ? "PRESENT"
          : r < 0.92
          ? "LATE"
          : "ABSENT_EXCUSED";
        tsBatch.push({
          monthKey: curMonthKey,
          workDate: wd,
          classId: cls.id,
          personType: "TA",
          targetKey: `TA_${cls.taId}`,
          userId: cls.taId,
          teacherId: null,
          status: taStatus,
          isSubstitute: false,
          substituteName: null,
          note: taStatus === "ABSENT_EXCUSED" ? "Xin nghỉ có phép" : null,
          recordedById: cls.taId,
        });
      }
    }
  }
  await prisma.workTimesheet.createMany({ data: tsBatch, skipDuplicates: true });

  console.log("=== HOÀN TẤT KHỞI TẠO DỮ LIỆU GIẢ ĐỊNH 4.000 HỌC SINH (100% ẢO) ===");
  console.log(`Admin: ${admin.email} / Admin@123`);
  console.log(`Phòng Giáo vụ: v.giau@titan.edu.vn, k.oanh@titan.edu.vn, h.anh@titan.edu.vn / Giaovu@123`);
  console.log(`Tổ Quản lý: d.linh, m.nhan, p.thao, p.thuy, n.sang, t.dieu, a.tuan (@titan.edu.vn) / Quanly@123`);
  console.log(`Tư vấn: tuvan.pnt, tuvan.dbp, tuvan.xh, tuvan.ldh, tuvan.gv (@titan.edu.vn) / Tuvan@123`);
  console.log(`Trợ giảng ảo: ta01..ta40@demo.titan.local / Trogiang@123`);
}

main()
  .catch((e) => {
    console.error("Seed 4000 error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
