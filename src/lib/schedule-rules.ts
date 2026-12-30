/**
 * Bảng quy ước TKB chuẩn của TITAN EDUCATION (theo file TKB chính thức)
 * Ưu tiên khớp theo:
 * 1. Bảng 2: Mã lớp cụ thể (Toán chuyên, T10G1/T10G2, Tiếng Anh tối trong tuần)
 * 2. Bảng 1: Quy tắc chung theo (Môn học + Khối 12 nếu có + Mã ca)
 */

export interface OfficialSchedule {
  daysOfWeek: string;
  timeRange: string;
}

// Bảng 2: Các lớp có lịch cố định theo đúng mã lớp
export const EXACT_CLASS_SCHEDULES: Record<string, OfficialSchedule> = {
  "10 CHUYÊN": { daysOfWeek: "CN", timeRange: "08:00 - 11:30" },
  "T10G1": { daysOfWeek: "4 - 6", timeRange: "17:45 - 20:00" },
  "T10G2": { daysOfWeek: "2 - 4 - 6", timeRange: "19:30 - 21:00" },

  // Toán Chuyên Phạm Ngọc Thạch (C)
  "6C1": { daysOfWeek: "5 - 7", timeRange: "17:30 - 19:00" },
  "6C2": { daysOfWeek: "CN", timeRange: "08:00 - 11:30" },
  "6C3": { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
  "7C1": { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
  "7C2": { daysOfWeek: "CN", timeRange: "08:00 - 11:30" },
  "7C3": { daysOfWeek: "3 - 5", timeRange: "17:30 - 19:00" },
  "7C4": { daysOfWeek: "CN", timeRange: "08:00 - 11:30" },
  "8C1": { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
  "8C2": { daysOfWeek: "CN", timeRange: "08:00 - 11:30" },
  "8C4": { daysOfWeek: "CN", timeRange: "08:00 - 11:30" },
  "9C1": { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
  "9C2": { daysOfWeek: "CN", timeRange: "08:00 - 11:30" },
  "9C3": { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
  "9C4": { daysOfWeek: "CN", timeRange: "08:00 - 11:30" },

  // Toán Chuyên 3 chi nhánh Xuân Hồng (1_), Lê Đại Hành (2_), Gò Vấp (3_)
  "1_6 CHUYÊN": { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
  "1_7 CHUYÊN": { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
  "1_8 CHUYÊN": { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
  "1_9 CHUYÊN": { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
  "2_6 CHUYÊN": { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
  "2_7 CHUYÊN": { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
  "2_8 CHUYÊN": { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
  "2_9 CHUYÊN": { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
  "3_6 CHUYÊN": { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
  "3_7 CHUYÊN": { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
  "3_8 CHUYÊN": { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
  "3_9 CHUYÊN": { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },

  // Tiếng Anh tối trong tuần
  "E8A": { daysOfWeek: "4 - 6", timeRange: "17:45 - 19:15" },
  "E8B": { daysOfWeek: "2 - 4", timeRange: "19:30 - 21:00" },
  "E8F": { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
  "E9 CHUYÊN": { daysOfWeek: "2 - 4", timeRange: "17:45 - 19:15" },
  "E9A": { daysOfWeek: "2 - 4", timeRange: "17:45 - 19:15" },
  "E9B": { daysOfWeek: "2 - 4", timeRange: "19:30 - 21:00" },
  "E9D1": { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
  "E9D2": { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
  "E9F": { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
  "E12A": { daysOfWeek: "4 - 6", timeRange: "17:45 - 19:15" },
  "E12B": { daysOfWeek: "4 - 6", timeRange: "19:30 - 21:00" },
  "1E8A": { daysOfWeek: "4 - 6", timeRange: "17:45 - 19:15" },
  "1E8B": { daysOfWeek: "4 - 6", timeRange: "19:30 - 21:00" },
  "1E9D": { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
  "1E9F": { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
  "2E9D": { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
  "2E9F": { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
  "3E9A": { daysOfWeek: "4 - 6", timeRange: "17:45 - 19:15" },
  "3E9B": { daysOfWeek: "4 - 6", timeRange: "19:30 - 21:00" },
  // IQ bổ sung
  "1IQ4B2": { daysOfWeek: "2", timeRange: "19:30 - 21:00" },
  "3IQ5D7": { daysOfWeek: "7", timeRange: "17:45 - 19:15" },
  // Sinh học 12
  "S12CN": { daysOfWeek: "CN", timeRange: "08:00 - 11:15" },
  "S12CN2": { daysOfWeek: "CN", timeRange: "08:00 - 11:15" },
};

// Bảng 1: Quy tắc chung theo (Môn -> Mã ca)
export const SUBJECT_SHIFT_RULES: Record<string, Record<string, OfficialSchedule>> = {
  T: {
    A: { daysOfWeek: "2 - 4 - 6", timeRange: "17:45 - 19:15" },
    B: { daysOfWeek: "2 - 4 - 6", timeRange: "19:30 - 21:00" },
    D: { daysOfWeek: "3 - 5 - 7", timeRange: "17:45 - 19:15" },
    F: { daysOfWeek: "3 - 5 - 7", timeRange: "19:30 - 21:00" },
    PCN: { daysOfWeek: "7 - CN", timeRange: "07:30 - 09:45" },
    QCN: { daysOfWeek: "7 - CN", timeRange: "09:45 - 12:00" },
    U7: { daysOfWeek: "7", timeRange: "13:30 - 17:30" },
    CN: { daysOfWeek: "CN", timeRange: "07:30 - 11:30" },
    G: { daysOfWeek: "2 - 4 - 6", timeRange: "17:45 - 19:15" },
  },
  IQ: {
    A2: { daysOfWeek: "2", timeRange: "17:30 - 19:00" },
    B2: { daysOfWeek: "2", timeRange: "19:30 - 21:00" },
    A4: { daysOfWeek: "4", timeRange: "17:30 - 19:00" },
    A6: { daysOfWeek: "6", timeRange: "17:30 - 19:00" },
    D3: { daysOfWeek: "3", timeRange: "17:30 - 19:00" },
    D5: { daysOfWeek: "5", timeRange: "17:30 - 19:00" },
    D7: { daysOfWeek: "7", timeRange: "17:45 - 19:15" },
    P: { daysOfWeek: "7", timeRange: "08:00 - 09:30" },
    Q: { daysOfWeek: "7", timeRange: "10:00 - 11:30" },
    T: { daysOfWeek: "7", timeRange: "14:00 - 15:30" },
    U: { daysOfWeek: "7", timeRange: "15:45 - 17:15" },
    CN_S1: { daysOfWeek: "CN", timeRange: "08:00 - 09:30" },
    CN_S2: { daysOfWeek: "CN", timeRange: "10:00 - 11:30" },
  },
  E: {
    PCN: { daysOfWeek: "7 - CN", timeRange: "08:00 - 09:30" },
    QCN: { daysOfWeek: "7 - CN", timeRange: "10:00 - 11:30" },
    U7: { daysOfWeek: "7", timeRange: "14:00 - 17:15" },
    "12DF": { daysOfWeek: "7", timeRange: "17:45 - 21:00" },
    DF: { daysOfWeek: "7", timeRange: "17:45 - 21:00" },
    A: { daysOfWeek: "4 - 6", timeRange: "17:45 - 19:15" },
    B: { daysOfWeek: "4 - 6", timeRange: "19:30 - 21:00" },
    D: { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
    F: { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
  },
  H: {
    A: { daysOfWeek: "4 - 6", timeRange: "17:45 - 19:15" },
    B: { daysOfWeek: "4 - 6", timeRange: "19:30 - 21:00" },
    D: { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
    F: { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
    U7: { daysOfWeek: "7", timeRange: "14:00 - 17:15" },
    CN: { daysOfWeek: "CN", timeRange: "08:00 - 11:15" },
    "12A": { daysOfWeek: "2 - 4 - 6", timeRange: "17:45 - 19:15" },
    "12B": { daysOfWeek: "2 - 4 - 6", timeRange: "19:30 - 21:00" },
    "12D": { daysOfWeek: "3 - 5 - 7", timeRange: "17:45 - 19:15" },
    "12F": { daysOfWeek: "3 - 5 - 7", timeRange: "19:30 - 21:00" },
    "12U7": { daysOfWeek: "7", timeRange: "13:30 - 17:30" },
    "12CN": { daysOfWeek: "CN", timeRange: "07:30 - 11:30" },
  },
  L: {
    A: { daysOfWeek: "4 - 6", timeRange: "17:45 - 19:15" },
    B: { daysOfWeek: "4 - 6", timeRange: "19:30 - 21:00" },
    D: { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
    F: { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
    U7: { daysOfWeek: "7", timeRange: "14:00 - 17:15" },
    CN: { daysOfWeek: "CN", timeRange: "08:00 - 11:15" },
    "12A": { daysOfWeek: "2 - 4 - 6", timeRange: "17:45 - 19:15" },
    "12B": { daysOfWeek: "2 - 4 - 6", timeRange: "19:30 - 21:00" },
    "12D": { daysOfWeek: "3 - 5 - 7", timeRange: "17:45 - 19:15" },
    "12F": { daysOfWeek: "3 - 5 - 7", timeRange: "19:30 - 21:00" },
    "12U7": { daysOfWeek: "7", timeRange: "13:30 - 17:30" },
    "12CN": { daysOfWeek: "CN", timeRange: "07:30 - 11:30" },
  },
  V: {
    A2: { daysOfWeek: "2", timeRange: "17:45 - 19:15" },
    B2: { daysOfWeek: "2", timeRange: "19:30 - 21:00" },
    D3: { daysOfWeek: "3", timeRange: "17:45 - 19:15" },
    A4: { daysOfWeek: "4", timeRange: "17:45 - 19:15" },
    D5: { daysOfWeek: "5", timeRange: "17:45 - 19:15" },
    A6: { daysOfWeek: "6", timeRange: "17:45 - 19:15" },
    D7: { daysOfWeek: "7", timeRange: "17:45 - 19:15" },
    F7: { daysOfWeek: "7", timeRange: "19:30 - 21:00" },
    A: { daysOfWeek: "4 - 6", timeRange: "17:45 - 19:15" },
    B: { daysOfWeek: "4 - 6", timeRange: "19:30 - 21:00" },
    D: { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
    F: { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
    PCN: { daysOfWeek: "7 - CN", timeRange: "07:30 - 09:45" },
    QCN: { daysOfWeek: "7 - CN", timeRange: "10:15 - 11:45" },
    U7: { daysOfWeek: "7", timeRange: "14:00 - 17:15" },
    CN_S1: { daysOfWeek: "CN", timeRange: "08:00 - 09:30" },
    CN_S2: { daysOfWeek: "CN", timeRange: "10:00 - 11:30" },
    "12DF": { daysOfWeek: "7", timeRange: "17:45 - 21:00" },
    DF: { daysOfWeek: "7", timeRange: "17:45 - 21:00" },
  },
  KH: {
    A: { daysOfWeek: "4 - 6", timeRange: "17:45 - 19:15" },
    B: { daysOfWeek: "4 - 6", timeRange: "19:30 - 21:00" },
    D: { daysOfWeek: "3 - 5", timeRange: "17:45 - 19:15" },
    F: { daysOfWeek: "3 - 5", timeRange: "19:30 - 21:00" },
    PCN: { daysOfWeek: "7 - CN", timeRange: "08:00 - 09:30" },
    QCN: { daysOfWeek: "7 - CN", timeRange: "10:00 - 11:30" },
    U7: { daysOfWeek: "7", timeRange: "14:00 - 17:15" },
  },
  S: {
    CN: { daysOfWeek: "CN", timeRange: "08:00 - 11:15" },
    "12CN": { daysOfWeek: "CN", timeRange: "08:00 - 11:15" },
  },
};

export function resolveOfficialSchedule(
  classCode: string,
  subjectCode: string,
  grade: number,
  shiftCode: string | null
): OfficialSchedule | null {
  const upperCode = classCode.trim().toUpperCase().replace(/\s+/g, " ");
  if (EXACT_CLASS_SCHEDULES[upperCode]) {
    return EXACT_CLASS_SCHEDULES[upperCode];
  }

  const subjRules = SUBJECT_SHIFT_RULES[subjectCode.toUpperCase()];
  if (!subjRules || !shiftCode) return null;

  const sh = shiftCode.toUpperCase();
  // Kiểm tra ngoại lệ Khối 12 trước (VD: H12A, L12B, H12CN, V12DF, E12DF)
  if (grade === 12 && subjRules[`12${sh}`]) {
    return subjRules[`12${sh}`];
  }
  if (subjRules[sh]) {
    return subjRules[sh];
  }
  return null;
}
