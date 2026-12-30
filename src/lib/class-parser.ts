/**
 * Bộ phân tích (Parser) mã lớp, tên giáo viên và chuẩn hóa số điện thoại / mã HS
 * Hỗ trợ đầy đủ 4 dạng mã lớp thực tế của trung tâm:
 * 1. Lớp thường: T10A1, T12D4, V12DF, H10U7, T9PCN4, V7CN_S1, IQ2CN_S1, IQ3A6, IQ3A2.2,
 *                1H11U7, 1IQ3P2, 1T8D, 1T9U7, 2H11A, 2IQ3Q, 2KH9A, 3E9B, 3KH6B
 * 2. Toán Chuyên TSC: 7C1, 8C2, 9C
 * 3. Toán Chuyên ĐBP & cơ sở khác: 10 CHUYÊN, 1_6 CHUYÊN, 2_6 CHUYÊN, 3_9 CHUYÊN
 * 4. Môn khác hệ Chuyên: E9 CHUYÊN, 1E9 CHUYÊN
 */

export interface ParsedClassCode {
  rawCode: string;
  campusPrefix: string; // "" | "1" | "2" | "3" | ...
  campusCode: string;   // "TSC" | "DBP" | "XH" | "LDH" | "GV" | "CS_<prefix>"
  subjectCode: string;  // "T" | "L" | "H" | "E" | "IQ" | "KH" | "V" | "C" | "CHUYEN"
  grade: number;        // 1..12
  shiftCode: string | null;
  sectionNo: string | null;
  isSpecialized: boolean;
}

const KNOWN_SUBJECTS = ["IQ", "KH", "T", "L", "H", "E", "V", "S"];
const KNOWN_SHIFTS = [
  "CN_S1",
  "CN_S2",
  "CN_S",
  "PCN",
  "QCN",
  "DF",
  "U7",
  "A2",
  "A4",
  "A6",
  "B2",
  "D3",
  "D5",
  "D7",
  "F7",
  "CN",
  "A",
  "B",
  "D",
  "F",
  "G",
  "P",
  "Q",
  "U",
  "T",
];

function resolveCampusCode(prefix: string, grade: number): string {
  if (!prefix) {
    return grade >= 10 ? "DBP" : "PNT";
  }
  if (prefix === "1") return "XH";
  if (prefix === "2") return "LDH";
  if (prefix === "3") return "GV";
  return `CS_${prefix}`;
}

export function parseClassCode(rawInput: string, fallbackSubject?: string): ParsedClassCode {
  const raw = rawInput.trim().replace(/\s+/g, " ");
  const upper = raw.toUpperCase();

  // Dạng 3 & 4: Kết thúc bằng CHUYÊN hoặc CHUYEN (VD: "10 CHUYÊN", "1_6 CHUYÊN", "E9 CHUYÊN", "3_9 CHUYÊN")
  const chuyenMatch = upper.match(/^(\d+)?_?([A-Z]{1,2})?(\d{1,2})\s+CHUY[EÊ]N(?:\s*([\d.]+))?$/);
  if (chuyenMatch) {
    const prefix = chuyenMatch[1] || "";
    const subj = chuyenMatch[2] || "";
    const grade = parseInt(chuyenMatch[3], 10);
    const sectionNo = chuyenMatch[4] || null;
    const campusCode = resolveCampusCode(prefix, grade);
    const subjectCode = subj && KNOWN_SUBJECTS.includes(subj) ? subj : "CHUYEN";
    return {
      rawCode: raw,
      campusPrefix: prefix,
      campusCode,
      subjectCode,
      grade,
      shiftCode: null,
      sectionNo,
      isSpecialized: true,
    };
  }

  // Dạng 2: Toán Chuyên Trụ sở chính (VD: "7C1", "9C", "8C2.1")
  const tscSpecMatch = upper.match(/^(\d{1,2})C([\d.]+)?$/);
  if (tscSpecMatch) {
    const grade = parseInt(tscSpecMatch[1], 10);
    const sectionNo = tscSpecMatch[2] || null;
    return {
      rawCode: raw,
      campusPrefix: "",
      campusCode: resolveCampusCode("", grade),
      subjectCode: "C",
      grade,
      shiftCode: null,
      sectionNo,
      isSpecialized: true,
    };
  }

  // Dạng 1: Lớp thường [CơSở?][Môn][Khối][Ca][STT?]
  // Thử tách prefix cơ sở ở đầu (1 chữ số trước chữ cái môn học)
  let prefix = "";
  let rest = upper;
  const prefixMatch = upper.match(/^(\d+)_?([A-Z].*)$/);
  if (prefixMatch) {
    prefix = prefixMatch[1];
    rest = prefixMatch[2];
  }

  // Tách môn học (ưu tiên mã 2 ký tự như IQ, KH trước)
  let subjectCode = "";
  for (const s of KNOWN_SUBJECTS) {
    if (rest.startsWith(s)) {
      subjectCode = s;
      rest = rest.slice(s.length);
      break;
    }
  }

  // Tách khối lớp (1-12)
  let grade = 10;
  const gradeMatch = rest.match(/^(1[0-2]|[1-9])(.*)$/);
  if (gradeMatch) {
    grade = parseInt(gradeMatch[1], 10);
    rest = gradeMatch[2].trim();
  }

  // Tách ca học và số thứ tự lớp
  let shiftCode: string | null = null;
  let sectionNo: string | null = null;

  if (rest) {
    for (const sh of KNOWN_SHIFTS) {
      if (rest.startsWith(sh)) {
        shiftCode = sh;
        const tail = rest.slice(sh.length).trim().replace(/^\./, "");
        if (tail) sectionNo = tail;
        break;
      }
    }
    if (!shiftCode) {
      const genericTail = rest.match(/^([A-Z_]+?)([\d.]+)?$/);
      if (genericTail) {
        shiftCode = genericTail[1] || null;
        sectionNo = genericTail[2] || null;
      } else {
        shiftCode = rest;
      }
    }
  }

  if (!subjectCode) {
    const fb = (fallbackSubject || "").trim().toUpperCase();
    if (fb.includes("CHUY")) subjectCode = "CHUYEN";
    else if (fb.includes("TOÁN") || fb === "T") subjectCode = "T";
    else if (fb.includes("LÝ") || fb === "L") subjectCode = "L";
    else if (fb.includes("HÓA") || fb === "H") subjectCode = "H";
    else if (fb.includes("ANH") || fb === "E") subjectCode = "E";
    else if (fb.includes("VĂN") || fb === "V") subjectCode = "V";
    else if (fb.includes("IQ") || fb.includes("TƯ DUY")) subjectCode = "IQ";
    else if (fb.includes("KHOA") || fb === "KH") subjectCode = "KH";
    else subjectCode = "T";
  }

  return {
    rawCode: raw,
    campusPrefix: prefix,
    campusCode: resolveCampusCode(prefix, grade),
    subjectCode,
    grade,
    shiftCode,
    sectionNo,
    isSpecialized: subjectCode === "C" || subjectCode === "CHUYEN",
  };
}

/**
 * Tách chuỗi Giáo viên theo thứ, ví dụ:
 * "Trần Nhật Quang (3) - Đỗ Trường Giang (5)"
 * -> [{ fullName: "Trần Nhật Quang", dayLabel: "3" }, { fullName: "Đỗ Trường Giang", dayLabel: "5" }]
 */
export function parseTeachersField(raw: string): Array<{ fullName: string; dayLabel: string | null }> {
  if (!raw || !raw.trim()) return [];
  const parts = raw
    .split(/\s*[-–/]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);

  const results: Array<{ fullName: string; dayLabel: string | null }> = [];
  for (const part of parts) {
    const m = part.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    if (m) {
      results.push({ fullName: m[1].trim(), dayLabel: m[2].trim() });
    } else {
      results.push({ fullName: part, dayLabel: null });
    }
  }
  return results;
}

/**
 * Chuẩn hóa số điện thoại Việt Nam (giữ số 0 đầu, loại bỏ khoảng trắng / dấu chấm)
 */
export function normalizePhone(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim();
  if (!s) return null;
  // Chỉ lấy cụm số đầu tiên nếu không có ghi chú, giữ digits
  const digits = s.replace(/[^\d]/g, "");
  if (!digits) return null;
  if (digits.startsWith("84") && digits.length >= 10) {
    return "0" + digits.slice(2);
  }
  if (digits.length === 9 && !digits.startsWith("0")) {
    return "0" + digits;
  }
  return digits;
}

/**
 * Chuẩn hóa Mã HS (giữ nguyên chuỗi và số 0 đầu)
 */
export function normalizeStudentCode(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  return String(raw).trim();
}

/**
 * Sửa chuỗi cột THỨ bị Excel tự động đổi thành Date, ví dụ:
 * "02/04/2006" -> "2 - 4 - 6"
 * "03/05/2007" -> "3 - 5 - 7"
 * "02/04/2026" (hoặc năm hiện tại khi gõ 2-4) -> "2 - 4"
 */
export function normalizeDaysOfWeekDisplay(raw: string | null | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  const dateMatch = trimmed.match(/^0?([2-7])\/0?([2-7])\/(\d{4})$/);
  if (dateMatch) {
    const d1 = parseInt(dateMatch[1], 10);
    const d2 = parseInt(dateMatch[2], 10);
    const year = parseInt(dateMatch[3], 10);
    const yLast = year % 100;
    if (yLast >= 2 && yLast <= 7 && year >= 2002 && year <= 2007) {
      return `${d1} - ${d2} - ${yLast}`;
    }
    return `${d1} - ${d2}`;
  }
  return trimmed;
}

/**
 * Đọc cột THỨ từ file TKB, ví dụ:
 * "2-4-6" hoặc "02/04/2006" -> [2, 4, 6]
 * "3 - 5" -> [3, 5]
 * "7 - CN" / "CN" -> [7, 8] / [8]  (quy ước: 2=Thứ 2 ... 7=Thứ 7, 8=Chủ nhật)
 */
export function parseDaysOfWeek(raw: string | null | undefined): number[] {
  if (!raw) return [];
  const fixed = normalizeDaysOfWeekDisplay(raw);
  const normalized = fixed
    .toUpperCase()
    .replace(/TH[UỨ]/g, "")
    .replace(/CH[UỦ]\s*NH[AẬ]T/g, "CN")
    .trim();

  const days = new Set<number>();
  if (/\bCN\b|CN/.test(normalized)) {
    days.add(8);
  }
  const matches = normalized.match(/[2-7]/g);
  if (matches) {
    for (const m of matches) {
      days.add(parseInt(m, 10));
    }
  }
  return Array.from(days).sort((a, b) => a - b);
}

/**
 * Tách cột THỜI GIAN, ví dụ: "17:45 - 19:15" -> { startTime: "17:45", endTime: "19:15" }
 */
export function parseTimeRange(raw: string | null | undefined): {
  startTime: string | null;
  endTime: string | null;
} {
  if (!raw) return { startTime: null, endTime: null };
  const matches = raw.match(/\d{1,2}\s*[:hH]\s*\d{2}/g);
  if (!matches || matches.length === 0) return { startTime: null, endTime: null };
  const fmt = (s: string) => {
    const parts = s.replace(/[hH]/, ":").split(":").map((p) => p.trim());
    return `${parts[0].padStart(2, "0")}:${parts[1].padStart(2, "0")}`;
  };
  return {
    startTime: fmt(matches[0]),
    endTime: matches[1] ? fmt(matches[1]) : null,
  };
}

/**
 * Chuyển JS Date.getDay() (0=CN, 1=T2..6=T7) sang quy ước VN (2..7, 8=CN)
 */
export function getVnDayOfWeek(date: Date): number {
  const d = date.getDay();
  return d === 0 ? 8 : d + 1;
}

export const VN_DAY_LABELS: Record<number, string> = {
  2: "Thứ 2",
  3: "Thứ 3",
  4: "Thứ 4",
  5: "Thứ 5",
  6: "Thứ 6",
  7: "Thứ 7",
  8: "Chủ nhật",
};

