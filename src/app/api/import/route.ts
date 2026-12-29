import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireRole, hashPassword, generateTempPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  parseClassCode,
  parseTeachersField,
  normalizeDaysOfWeekDisplay,
  parseDaysOfWeek,
  parseTimeRange,
  normalizePhone,
  normalizeStudentCode,
} from "@/lib/class-parser";
import { sendSystemEmail } from "@/lib/email";

function cleanHeader(h: unknown): string {
  return String(h || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ");
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if (obj.text) return String(obj.text).trim();
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((r: { text?: string }) => r.text || "").join("").trim();
    }
    if (obj.result !== undefined) return String(obj.result).trim();
    if (val instanceof Date) {
      const d = val.getDate().toString().padStart(2, "0");
      const m = (val.getMonth() + 1).toString().padStart(2, "0");
      return `${d}/${m}/${val.getFullYear()}`;
    }
  }
  return String(val).trim();
}

function findCol(headers: string[], candidates: string[]): number {
  for (const cand of candidates) {
    const idx = headers.findIndex((h) => h === cand || h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "ACADEMIC_AFFAIRS"]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const type = String(formData.get("type") || "");
    const mode = String(formData.get("mode") || "preview"); // preview | commit

    if (!file || !["tas", "classes", "students"].includes(type)) {
      return NextResponse.json({ error: "Thiếu file Excel hoặc loại import không hợp lệ" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);

    const worksheet = workbook.worksheets[0];
    if (!worksheet || worksheet.rowCount < 2) {
      return NextResponse.json({ error: "File Excel trống hoặc không có dữ liệu" }, { status: 400 });
    }

    // Tìm dòng header (dòng đầu tiên có ít nhất 2 ô có chữ)
    let headerRowIdx = 1;
    let headers: string[] = [];
    for (let r = 1; r <= Math.min(5, worksheet.rowCount); r++) {
      const row = worksheet.getRow(r);
      const vals: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        vals[colNumber - 1] = cleanHeader(cellToString(cell.value));
      });
      if (vals.filter(Boolean).length >= 2) {
        headerRowIdx = r;
        headers = vals;
        break;
      }
    }

    const rawRows: string[][] = [];
    for (let r = headerRowIdx + 1; r <= worksheet.rowCount; r++) {
      const row = worksheet.getRow(r);
      const vals: string[] = [];
      let hasData = false;
      for (let c = 1; c <= headers.length; c++) {
        const txt = cellToString(row.getCell(c).value);
        if (txt) hasData = true;
        vals.push(txt);
      }
      if (hasData) rawRows.push(vals);
    }

    // ==================== 1. IMPORT TRỢ GIẢNG ====================
    if (type === "tas") {
      const iName = findCol(headers, ["ho ten tro giang", "ho ten", "ten tro giang", "tro giang"]);
      const iPhone = findCol(headers, ["so dien thoai", "sdt", "dien thoai"]);
      const iEmail = findCol(headers, ["email", "mail"]);
      const iBirth = findCol(headers, ["nam sinh"]);
      const iPerm = findCol(headers, ["dia chi thuong tru", "thuong tru"]);
      const iTemp = findCol(headers, ["dia chi tam tru", "tam tru"]);
      const iUni = findCol(headers, ["truong dh", "truong dai hoc", "truong"]);
      const iMajor = findCol(headers, ["chuyen nganh", "nganh"]);

      if (iName === -1 || iEmail === -1) {
        return NextResponse.json(
          { error: "Không tìm thấy cột 'Họ tên trợ giảng' và 'Email' trong file Excel" },
          { status: 400 }
        );
      }

      const preview: Array<Record<string, unknown>> = [];
      const errors: string[] = [];
      const createdAccounts: Array<{ fullName: string; email: string; tempPassword: string }> = [];
      let importedCount = 0;

      for (let idx = 0; idx < rawRows.length; idx++) {
        const row = rawRows[idx];
        const fullName = row[iName] || "";
        const email = (row[iEmail] || "").toLowerCase();
        const phone = iPhone >= 0 ? normalizePhone(row[iPhone]) : null;
        const birthYear = iBirth >= 0 && row[iBirth] ? parseInt(row[iBirth], 10) || null : null;
        const permanentAddress = iPerm >= 0 ? row[iPerm] || null : null;
        const temporaryAddress = iTemp >= 0 ? row[iTemp] || null : null;
        const university = iUni >= 0 ? row[iUni] || null : null;
        const major = iMajor >= 0 ? row[iMajor] || null : null;

        if (!fullName || !email || !email.includes("@")) {
          errors.push(`Dòng ${headerRowIdx + 1 + idx}: Thiếu họ tên hoặc email không hợp lệ (${email})`);
          continue;
        }

        if (preview.length < 30) {
          preview.push({ fullName, phone, email, birthYear, university, major });
        }

        if (mode === "commit") {
          try {
            let existing = await prisma.user.findUnique({ where: { email } });
            if (!existing && phone) {
              // Nếu trùng SĐT với tài khoản demo @qltg.vn thì cập nhật sang email thật
              const byPhone = await prisma.user.findFirst({
                where: { phone, email: { endsWith: "@qltg.vn" } },
              });
              if (byPhone) existing = byPhone;
            }

            if (existing) {
              await prisma.user.update({
                where: { id: existing.id },
                data: {
                  email,
                  fullName,
                  phone: phone || existing.phone,
                  birthYear,
                  permanentAddress,
                  temporaryAddress,
                  university,
                  major,
                },
              });
            } else {
              const tempPassword = generateTempPassword(8);
              const passwordHash = await hashPassword(tempPassword);
              await prisma.user.create({
                data: {
                  email,
                  fullName,
                  phone,
                  role: "TA",
                  passwordHash,
                  mustChangePassword: true,
                  birthYear,
                  permanentAddress,
                  temporaryAddress,
                  university,
                  major,
                },
              });
              createdAccounts.push({ fullName, email, tempPassword });
              await sendSystemEmail({
                to: email,
                subject: "[TITAN EDUCATION] Cấp tài khoản Trợ giảng",
                text: `Chào ${fullName},\nTài khoản đăng nhập TITAN EDUCATION của bạn:\nEmail: ${email}\nMật khẩu tạm: ${tempPassword}\nVui lòng đổi mật khẩu sau khi đăng nhập.`,
              });
            }
            importedCount++;
          } catch (rowErr) {
            const msg = rowErr instanceof Error ? rowErr.message : "Lỗi ghi DB";
            errors.push(`Dòng ${headerRowIdx + 1 + idx} (${email}): ${msg}`);
          }
        }
      }

      return NextResponse.json({
        mode,
        totalRows: rawRows.length,
        importedCount: mode === "commit" ? importedCount : rawRows.length - errors.length,
        errors,
        preview,
        createdAccounts,
      });
    }

    // ==================== 2. IMPORT LỚP HỌC & PHÂN CÔNG ====================
    if (type === "classes") {
      const iSubject = findCol(headers, ["mon hoc", "mon"]);
      const iClass = findCol(headers, ["lop", "ma lop"]);
      const iTeacher = findCol(headers, ["giao vien", "gv"]);
      const iDays = findCol(headers, ["thu"]);
      const iTime = findCol(headers, ["thoi gian", "gio hoc", "gio"]);
      const iTA = findCol(headers, ["tro giang", "ten tro giang"]);
      const iTAPhone = findCol(headers, ["sdt tg", "sdt tro giang", "so dien thoai", "sdt"]);

      if (iClass === -1) {
        return NextResponse.json({ error: "Không tìm thấy cột 'LỚP' hoặc 'Mã lớp'" }, { status: 400 });
      }

      const campuses = await prisma.campus.findMany();
      const subjects = await prisma.subject.findMany();
      const allTAs = await prisma.user.findMany({ where: { role: "TA" } });

      const campusByCode = new Map(campuses.map((c) => [c.code, c.id]));
      const subjectByCode = new Map(subjects.map((s) => [s.code, s.id]));
      const taByPhone = new Map(allTAs.filter((t) => t.phone).map((t) => [t.phone!, t.id]));
      const taByName = new Map(allTAs.map((t) => [t.fullName.toLowerCase(), t.id]));

      const preview: Array<Record<string, unknown>> = [];
      const errors: string[] = [];
      let importedCount = 0;

      for (let idx = 0; idx < rawRows.length; idx++) {
        const row = rawRows[idx];
        const rawClass = row[iClass] || "";
        if (!rawClass) continue;

        const rawSubject = iSubject >= 0 ? row[iSubject] : "";
        const rawTeachers = iTeacher >= 0 ? row[iTeacher] : "";
        const daysOfWeek = iDays >= 0 ? normalizeDaysOfWeekDisplay(row[iDays]) : "";
        const timeRange = iTime >= 0 ? row[iTime] : "";
        const taName = iTA >= 0 ? row[iTA] : "";
        const taPhone = iTAPhone >= 0 ? normalizePhone(row[iTAPhone]) : null;

        const parsed = parseClassCode(rawClass, rawSubject);
        const taId =
          (taPhone && taByPhone.get(taPhone)) ||
          (taName && taByName.get(taName.toLowerCase())) ||
          null;

        if (taName && !taId) {
          errors.push(
            `Dòng ${headerRowIdx + 1 + idx} (${rawClass}): Không tìm thấy tài khoản TG "${taName}" (${taPhone || "không SĐT"}) — vẫn tạo lớp nhưng chưa gắn TG.`
          );
        }

        if (preview.length < 30) {
          preview.push({
            classCode: parsed.rawCode,
            campusCode: parsed.campusCode,
            subjectCode: parsed.subjectCode,
            grade: parsed.grade,
            shiftCode: parsed.shiftCode || "-",
            rawTeachers,
            daysOfWeek,
            timeRange,
            taMatched: taId ? `${taName} (Khớp)` : taName ? `${taName} (Chưa có TK)` : "-",
          });
        }

        if (mode === "commit") {
          let campusId = campusByCode.get(parsed.campusCode);
          if (!campusId) {
            const newCampus = await prisma.campus.create({
              data: {
                code: parsed.campusCode,
                name: `Cơ sở ${parsed.campusPrefix || parsed.campusCode}`,
                classPrefix: parsed.campusPrefix,
              },
            });
            campusId = newCampus.id;
            campusByCode.set(newCampus.code, newCampus.id);
          }

          let subjectId = subjectByCode.get(parsed.subjectCode);
          if (!subjectId) {
            const newSubj = await prisma.subject.create({
              data: { code: parsed.subjectCode, name: rawSubject || parsed.subjectCode },
            });
            subjectId = newSubj.id;
            subjectByCode.set(newSubj.code, newSubj.id);
          }

          const scheduleDays = parseDaysOfWeek(daysOfWeek);
          const { startTime, endTime } = parseTimeRange(timeRange);

          const cls = await prisma.class.upsert({
            where: { classCode: parsed.rawCode },
            update: {
              campusId,
              subjectId,
              grade: parsed.grade,
              shiftCode: parsed.shiftCode,
              sectionNo: parsed.sectionNo,
              isSpecialized: parsed.isSpecialized,
              daysOfWeek: daysOfWeek || null,
              scheduleDays,
              startTime,
              endTime,
              timeRange: timeRange || null,
              rawTeachers: rawTeachers || null,
            },
            create: {
              classCode: parsed.rawCode,
              campusId,
              subjectId,
              grade: parsed.grade,
              shiftCode: parsed.shiftCode,
              sectionNo: parsed.sectionNo,
              isSpecialized: parsed.isSpecialized,
              daysOfWeek: daysOfWeek || null,
              scheduleDays,
              startTime,
              endTime,
              timeRange: timeRange || null,
              rawTeachers: rawTeachers || null,
            },
          });

          if (rawTeachers) {
            const parsedTeachers = parseTeachersField(rawTeachers);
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
          }

          if (taId) {
            await prisma.classTA.upsert({
              where: { classId_taId: { classId: cls.id, taId } },
              update: {},
              create: { classId: cls.id, taId },
            });
          }
          importedCount++;
        }
      }

      return NextResponse.json({
        mode,
        totalRows: rawRows.length,
        importedCount: mode === "commit" ? importedCount : rawRows.length,
        errors,
        preview,
      });
    }

    // ==================== 3. IMPORT HỌC SINH ====================
    const iCode = findCol(headers, ["ma hs", "ma hoc sinh", "mahs"]);
    const iName = findCol(headers, ["ho ten", "ho va ten", "ten hoc sinh"]);
    const iGender = findCol(headers, ["gioi tinh"]);
    const iDob = findCol(headers, ["ngay sinh"]);
    const iSchool = findCol(headers, ["truong dang hoc", "truong"]);
    const iContactName = findCol(headers, ["nguoi lien he", "phu huynh"]);
    const iContactPhone = findCol(headers, ["dien thoai nguoi lien he", "sdt lien he", "dien thoai"]);
    const iSecPhone = findCol(headers, ["sdt con lai", "sdt phu", "so dien thoai khac"]);
    const iEmail = findCol(headers, ["email"]);
    const iClassCodes = findCol(headers, ["ma lop", "lop dang hoc", "lop"]);

    if (iCode === -1 || iName === -1) {
      return NextResponse.json({ error: "Không tìm thấy cột 'Mã HS' và 'Họ tên'" }, { status: 400 });
    }

    const allClasses = await prisma.class.findMany({ select: { id: true, classCode: true, grade: true } });
    const classByCode = new Map(allClasses.map((c) => [c.classCode.toUpperCase(), c]));

    const preview: Array<Record<string, unknown>> = [];
    const errors: string[] = [];
    let importedCount = 0;

    for (let idx = 0; idx < rawRows.length; idx++) {
      const row = rawRows[idx];
      const studentCode = normalizeStudentCode(row[iCode]);
      const fullName = row[iName] || "";
      if (!studentCode || !fullName) {
        errors.push(`Dòng ${headerRowIdx + 1 + idx}: Thiếu Mã HS hoặc Họ tên`);
        continue;
      }

      const rawClassesCell = iClassCodes >= 0 ? row[iClassCodes] || "" : "";
      const classCodes = rawClassesCell
        .split(/[,;\n]+/)
        .map((c) => c.trim())
        .filter(Boolean);

      const matchedClasses = classCodes
        .map((c) => classByCode.get(c.toUpperCase()))
        .filter(Boolean) as Array<{ id: string; classCode: string; grade: number }>;

      const missingClasses = classCodes.filter((c) => !classByCode.has(c.toUpperCase()));
      if (missingClasses.length > 0 && errors.length < 50) {
        errors.push(
          `Dòng ${headerRowIdx + 1 + idx} (${studentCode}): Chưa tồn tại lớp [${missingClasses.join(", ")}] — cần nạp file Lớp trước.`
        );
      }

      const inferredGrade = matchedClasses[0]?.grade ?? null;

      if (preview.length < 30) {
        preview.push({
          studentCode,
          fullName,
          gender: iGender >= 0 ? row[iGender] : "",
          dateOfBirth: iDob >= 0 ? row[iDob] : "",
          schoolName: iSchool >= 0 ? row[iSchool] : "",
          contactPhone: iContactPhone >= 0 ? normalizePhone(row[iContactPhone]) : "",
          classes: classCodes.join(", "),
        });
      }

      if (mode === "commit") {
        const student = await prisma.student.upsert({
          where: { studentCode },
          update: {
            fullName,
            gender: iGender >= 0 ? row[iGender] || null : undefined,
            dateOfBirth: iDob >= 0 ? row[iDob] || null : undefined,
            schoolName: iSchool >= 0 ? row[iSchool] || null : undefined,
            contactName: iContactName >= 0 ? row[iContactName] || null : undefined,
            contactPhone: iContactPhone >= 0 ? normalizePhone(row[iContactPhone]) : undefined,
            secondaryPhone: iSecPhone >= 0 ? row[iSecPhone] || null : undefined,
            email: iEmail >= 0 ? row[iEmail] || null : undefined,
            ...(inferredGrade ? { currentGrade: inferredGrade } : {}),
          },
          create: {
            studentCode,
            fullName,
            gender: iGender >= 0 ? row[iGender] || null : null,
            dateOfBirth: iDob >= 0 ? row[iDob] || null : null,
            schoolName: iSchool >= 0 ? row[iSchool] || null : null,
            contactName: iContactName >= 0 ? row[iContactName] || null : null,
            contactPhone: iContactPhone >= 0 ? normalizePhone(row[iContactPhone]) : null,
            secondaryPhone: iSecPhone >= 0 ? row[iSecPhone] || null : null,
            email: iEmail >= 0 ? row[iEmail] || null : null,
            currentGrade: inferredGrade,
          },
        });

        for (const mc of matchedClasses) {
          await prisma.classStudent.upsert({
            where: { classId_studentId: { classId: mc.id, studentId: student.id } },
            update: {},
            create: { classId: mc.id, studentId: student.id, status: "ACTIVE" },
          });
        }
        importedCount++;
      }
    }

    return NextResponse.json({
      mode,
      totalRows: rawRows.length,
      importedCount: mode === "commit" ? importedCount : rawRows.length - errors.length,
      errors,
      preview,
    });
  } catch (err) {
    console.error("Import error:", err);
    const detail = err instanceof Error ? err.message : "Không rõ nguyên nhân";
    return NextResponse.json(
      { error: `Lỗi xử lý file Excel: ${detail}` },
      { status: 500 }
    );
  }
}
