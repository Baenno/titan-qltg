import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildClassAccessWhere } from "@/lib/scope";

export async function GET(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const template = searchParams.get("template");
  const report = searchParams.get("report");
  const classId = searchParams.get("classId");
  const monthKey = searchParams.get("month") || new Date().toISOString().slice(0, 7);

  const wb = new ExcelJS.Workbook();
  let filename = "export.xlsx";

  // ==================== TẢI FILE EXCEL MẪU ====================
  if (template === "tas") {
    const ws = wb.addWorksheet("TroGiang");
    ws.addRow([
      "Họ tên trợ giảng",
      "Số điện thoại",
      "Email",
      "Năm sinh",
      "Địa chỉ thường trú",
      "Địa chỉ tạm trú",
      "Trường ĐH đang theo học",
      "Chuyên ngành",
    ]);
    ws.addRow([
      "Đỗ Nguyễn Quang Trường",
      "0838153778",
      "truong.ta@qltg.vn",
      2004,
      "TP. Hồ Chí Minh",
      "Quận Gò Vấp, TP.HCM",
      "ĐH Sư Phạm TP.HCM",
      "Sư phạm Toán",
    ]);
    filename = "Mau_Import_TroGiang.xlsx";
  } else if (template === "classes") {
    const ws = wb.addWorksheet("LopHoc");
    ws.addRow(["MÔN HỌC", "LỚP", "GIÁO VIÊN", "THỨ", "THỜI GIAN", "TRỢ GIẢNG", "SĐT TG"]);
    ws.addRow([
      "CHUYÊN",
      "3_6 CHUYÊN",
      "Trần Nhật Quang (3) - Đỗ Trường Giang (5)",
      "3 - 5",
      "17:45 - 19:15",
      "Đỗ Nguyễn Quang Trường",
      "0838153778",
    ]);
    filename = "Mau_Import_LopHoc.xlsx";
  } else if (template === "students") {
    const ws = wb.addWorksheet("HocSinh");
    ws.addRow([
      "Mã HS",
      "Họ tên",
      "Giới tính",
      "Ngày sinh",
      "Trường đang học",
      "Người liên hệ",
      "Điện thoại người liên hệ",
      "SĐT còn lại",
      "Email",
      "Mã lớp",
    ]);
    ws.addRow([
      "0908200334",
      "Nguyễn Bảo Anh",
      "Nam",
      "05/12/2009",
      "Gia Định",
      "Nguyễn Thái Hà",
      "0933960299",
      "0347450048 (ba)",
      "ha.nguyenthai@gmail.com",
      "T10A1, H10U7",
    ]);
    filename = "Mau_Import_HocSinh.xlsx";
  }
  // ==================== XUẤT BÁO CÁO THẬT ====================
  else if (report === "attendance") {
    const ws = wb.addWorksheet("DiemDanh");
    ws.addRow([
      "Mã lớp",
      "Ngày học",
      "Mã HS",
      "Họ tên HS",
      "Trạng thái điểm danh",
      "Số phút trễ",
      "Ghi chú điểm danh",
      "BTVN",
    ]);

    const records = await prisma.attendance.findMany({
      where: classId ? { session: { classId } } : {},
      include: {
        student: { select: { studentCode: true, fullName: true } },
        session: {
          include: {
            class: { select: { classCode: true } },
            homeworks: true,
          },
        },
      },
      orderBy: { session: { sessionDate: "desc" } },
      take: 5000,
    });

    for (const r of records) {
      const hw = r.session.homeworks.find((h) => h.studentId === r.studentId);
      ws.addRow([
        r.session.class.classCode,
        r.session.sessionDate.toLocaleDateString("vi-VN"),
        r.student.studentCode,
        r.student.fullName,
        r.status,
        r.lateMinutes ?? "",
        r.note ?? "",
        hw?.status ?? "",
      ]);
    }
    filename = "BaoCao_DiemDanh_BTVN.xlsx";
  } else if (report === "tasks") {
    const ws = wb.addWorksheet("NhiemVu_TG");
    ws.addRow([
      "Nhiệm vụ",
      "Lớp",
      "Trợ giảng",
      "Email TG",
      "Người giao",
      "Hạn chót",
      "Trạng thái",
      "Số lần nhắc",
    ]);
    const tasks = await prisma.task.findMany({
      include: {
        assignee: { select: { fullName: true, email: true } },
        creator: { select: { fullName: true } },
        class: { select: { classCode: true } },
      },
      orderBy: { dueAt: "desc" },
      take: 2000,
    });
    for (const t of tasks) {
      ws.addRow([
        t.title,
        t.class?.classCode || "-",
        t.assignee.fullName,
        t.assignee.email,
        t.creator.fullName,
        t.dueAt.toLocaleString("vi-VN"),
        t.status,
        t.remindedCount,
      ]);
    }
    filename = "BaoCao_TienDo_TroGiang.xlsx";
  } else if (report === "students") {
    const ws = wb.addWorksheet("DanhSachHocSinh");
    ws.addRow([
      "Mã HS",
      "Họ tên",
      "Giới tính",
      "Ngày sinh",
      "Trường",
      "Phụ huynh",
      "SĐT liên hệ",
      "SĐT còn lại",
      "Email",
      "Các lớp đang học",
    ]);
    const students = await prisma.student.findMany({
      include: {
        enrollments: { include: { class: { select: { classCode: true } } } },
      },
      orderBy: { fullName: "asc" },
      take: 15000,
    });
    for (const s of students) {
      ws.addRow([
        s.studentCode,
        s.fullName,
        s.gender || "",
        s.dateOfBirth || "",
        s.schoolName || "",
        s.contactName || "",
        s.contactPhone || "",
        s.secondaryPhone || "",
        s.email || "",
        s.enrollments.map((e) => `${e.class.classCode} (${e.status})`).join(", "),
      ]);
    }
    filename = "DanhSach_HocSinh.xlsx";
  } else if (report === "meetings") {
    const ws = wb.addWorksheet("BaoCao_Hop_TroGiang");
    ws.addRow([
      "Kỳ họp",
      "Ngày họp",
      "Trợ giảng",
      "Email",
      "SĐT",
      "Cơ sở dự họp",
      "Trạng thái",
      "Số phút trễ",
      "Ghi chú",
    ]);
    const records = await prisma.meetingAttendance.findMany({
      include: {
        meeting: { select: { title: true, meetingDate: true } },
        user: { select: { fullName: true, email: true, phone: true } },
        campus: { select: { name: true } },
      },
      orderBy: { meeting: { meetingDate: "desc" } },
      take: 5000,
    });
    for (const r of records) {
      ws.addRow([
        r.meeting.title,
        r.meeting.meetingDate.toLocaleDateString("vi-VN"),
        r.user.fullName,
        r.user.email,
        r.user.phone || "",
        r.campus?.name || "-",
        r.status,
        r.lateMinutes ?? "",
        r.note || "",
      ]);
    }
    filename = "BaoCao_Hop_TroGiang.xlsx";
  } else if (report === "ta_credentials") {
    if (auth.user.role !== "ADMIN" && auth.user.role !== "ACADEMIC_AFFAIRS") {
      return NextResponse.json({ error: "Chỉ Admin và Phòng Giáo vụ được tải danh sách mật khẩu" }, { status: 403 });
    }
    const ws = wb.addWorksheet("TaiKhoan_MatKhau_TG");
    ws.addRow([
      "STT",
      "Họ tên Trợ giảng",
      "Số điện thoại",
      "Email đăng nhập",
      "Mật khẩu tạm gần nhất",
      "Trạng thái mật khẩu",
      "Ngày cấp",
    ]);

    const [tas, logs] = await Promise.all([
      prisma.user.findMany({
        where: { role: "TA", isActive: true },
        orderBy: { fullName: "asc" },
      }),
      prisma.emailLog.findMany({
        where: {
          OR: [
            { body: { contains: "Mật khẩu tạm" } },
            { subject: { contains: "mật khẩu" } },
            { subject: { contains: "tài khoản" } },
          ],
        },
        orderBy: { createdAt: "desc" },
        take: 5000,
      }),
    ]);

    // Lấy mật khẩu tạm mới nhất cho từng email
    const pwByEmail = new Map<string, { pw: string; date: Date }>();
    for (const log of logs) {
      const em = log.toEmail.toLowerCase();
      if (pwByEmail.has(em)) continue;
      const m = log.body.match(/Mật khẩu tạm(?:\s+mới của bạn là)?:\s*([^\s\r\n]+)/i);
      if (m && m[1]) {
        pwByEmail.set(em, { pw: m[1].trim(), date: log.createdAt });
      }
    }

    tas.forEach((ta, idx) => {
      const info = pwByEmail.get(ta.email.toLowerCase());
      ws.addRow([
        idx + 1,
        ta.fullName,
        ta.phone || "",
        ta.email,
        info ? info.pw : "(Tài khoản mẫu / Chưa có log)",
        ta.mustChangePassword ? "Chưa đổi mật khẩu" : "Đã tự đổi mật khẩu",
        info ? info.date.toLocaleString("vi-VN") : "",
      ]);
    });

    ws.columns = [
      { width: 6 },
      { width: 28 },
      { width: 15 },
      { width: 32 },
      { width: 22 },
      { width: 22 },
      { width: 20 },
    ];
    filename = "DanhSach_TaiKhoan_MatKhauTam_TG.xlsx";
  } else if (report === "timesheet") {
    if (auth.user.role === "TA") {
      return NextResponse.json({ error: "Không có quyền xuất bảng chấm công tổng" }, { status: 403 });
    }
    const accessWhere = await buildClassAccessWhere(auth.user.id, auth.user.role);
    const entries = await prisma.workTimesheet.findMany({
      where: { monthKey, class: accessWhere },
      include: {
        class: {
          select: {
            classCode: true,
            campus: { select: { name: true } },
            _count: { select: { students: { where: { status: "ACTIVE" } } } },
          },
        },
        user: { select: { id: true, fullName: true, email: true, phone: true } },
        teacher: { select: { fullName: true } },
        lockedBy: { select: { fullName: true } },
      },
      orderBy: [{ workDate: "asc" }, { class: { classCode: "asc" } }],
    });

    const taEntries = entries.filter((x) => x.personType === "TA");
    const statusLabelMap: Record<string, string> = {
      PRESENT: "Có mặt",
      LATE: "Đi trễ",
      ABSENT_EXCUSED: "Vắng có phép",
      ABSENT_UNEXCUSED: "Vắng không phép",
    };
    const vnDayLabels = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];

    // Sheet 1: Tổng hợp chấm công từng Trợ giảng (tổng ca làm việc, ca chính, ca đi thay, sĩ số)
    const taSummaryMap = new Map<
      string,
      {
        name: string;
        phone: string;
        email: string;
        workedTotal: number;
        regularWorked: number;
        subWorked: number;
        lateCount: number;
        absentCount: number;
        totalStudentServed: number;
      }
    >();

    for (const e of taEntries) {
      if (!e.userId || !e.user) continue;
      const bucket = taSummaryMap.get(e.userId) || {
        name: e.user.fullName,
        phone: e.user.phone || "",
        email: e.user.email,
        workedTotal: 0,
        regularWorked: 0,
        subWorked: 0,
        lateCount: 0,
        absentCount: 0,
        totalStudentServed: 0,
      };
      const isWorked = e.status === "PRESENT" || e.status === "LATE";
      if (isWorked) {
        bucket.workedTotal++;
        if (e.isSubstitute) bucket.subWorked++;
        else bucket.regularWorked++;
        const stCount = e.studentCountSnapshot ?? e.class._count.students;
        bucket.totalStudentServed += stCount;
      } else {
        bucket.absentCount++;
      }
      if (e.status === "LATE") bucket.lateCount++;
      taSummaryMap.set(e.userId, bucket);
    }

    const wsSummary = wb.addWorksheet("TongHop_ChamCong_TG");
    wsSummary.addRow([
      "STT",
      "Trợ giảng",
      "SĐT",
      "Email",
      "Tổng ca tính công",
      "Ca chính thức",
      "Ca đi thay",
      "Số ca đi trễ",
      "Số ca vắng",
      "Tổng lượt HS (đang học)",
      "Sĩ số TB / ca",
    ]);
    let stt = 1;
    for (const s of Array.from(taSummaryMap.values()).sort((a, b) => b.workedTotal - a.workedTotal)) {
      const avgSt = s.workedTotal > 0 ? Number((s.totalStudentServed / s.workedTotal).toFixed(1)) : 0;
      wsSummary.addRow([
        stt++,
        s.name,
        s.phone,
        s.email,
        s.workedTotal,
        s.regularWorked,
        s.subWorked,
        s.lateCount,
        s.absentCount,
        s.totalStudentServed,
        avgSt,
      ]);
    }
    wsSummary.getRow(1).font = { bold: true };
    wsSummary.columns = [
      { width: 6 },
      { width: 26 },
      { width: 14 },
      { width: 28 },
      { width: 18 },
      { width: 15 },
      { width: 14 },
      { width: 14 },
      { width: 13 },
      { width: 22 },
      { width: 15 },
    ];

    // Sheet 2: Chi tiết từng ca làm việc của Trợ giảng kèm Sĩ số HS đang theo học tại thời điểm chấm công
    const wsTA = wb.addWorksheet("ChiTiet_CaLamViec_TG");
    wsTA.addRow([
      "Ngày",
      "Thứ",
      "Cơ sở",
      "Mã lớp",
      "Trợ giảng",
      "SĐT",
      "Loại ca",
      "Trạng thái",
      "Sĩ số HS đang học",
      "Tư vấn khóa xác nhận",
      "Người trực thay (nếu vắng)",
      "Ghi chú",
    ]);
    for (const e of taEntries) {
      const stCount = e.studentCountSnapshot ?? e.class._count.students;
      wsTA.addRow([
        e.workDate.toLocaleDateString("vi-VN"),
        vnDayLabels[e.workDate.getDay()] || "",
        e.class.campus.name,
        e.class.classCode,
        e.user?.fullName || "-",
        e.user?.phone || "",
        e.isSubstitute ? "Đi thay" : "Ca chính",
        statusLabelMap[e.status] || e.status,
        e.status === "PRESENT" || e.status === "LATE" ? stCount : 0,
        e.isLockedByConsultant ? `Đã khóa (${e.lockedBy?.fullName || "Tư vấn"})` : "Chưa khóa",
        e.substituteName || "",
        e.note || "",
      ]);
    }
    wsTA.getRow(1).font = { bold: true };
    wsTA.columns = [
      { width: 13 },
      { width: 10 },
      { width: 20 },
      { width: 15 },
      { width: 25 },
      { width: 14 },
      { width: 12 },
      { width: 16 },
      { width: 18 },
      { width: 24 },
      { width: 24 },
      { width: 26 },
    ];

    const wsGV = wb.addWorksheet("ChamCong_GiaoVien");
    wsGV.addRow([
      "Ngày",
      "Cơ sở",
      "Mã lớp",
      "Giáo viên chính",
      "Trạng thái",
      "GV / TG dạy thay",
      "Ghi chú",
    ]);
    for (const e of entries.filter((x) => x.personType === "TEACHER")) {
      wsGV.addRow([
        e.workDate.toLocaleDateString("vi-VN"),
        e.class.campus.name,
        e.class.classCode,
        e.teacher?.fullName || "-",
        statusLabelMap[e.status] || e.status,
        e.substituteName || "",
        e.note || "",
      ]);
    }
    wsGV.getRow(1).font = { bold: true };
    filename = `BangChamCong_GV_TG_${monthKey}.xlsx`;
  } else if (report === "ta_absence_report") {
    if (auth.user.role === "TA") {
      return NextResponse.json({ error: "Không có quyền xuất báo cáo này" }, { status: 403 });
    }
    const accessWhere = await buildClassAccessWhere(auth.user.id, auth.user.role);
    const [entries, settings] = await Promise.all([
      prisma.workTimesheet.findMany({
        where: { monthKey, personType: "TA", class: accessWhere },
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true } },
          class: { select: { id: true, classCode: true, campus: { select: { name: true } } } },
        },
      }),
      prisma.systemSetting.findMany({
        where: { key: { in: ["TA_MAX_OVERALL_ABSENCE_PCT", "TA_MAX_CLASS_ABSENCE_PCT"] } },
      }),
    ]);

    const sMap = new Map(settings.map((s) => [s.key, Number(s.value)]));
    const maxOverall = sMap.get("TA_MAX_OVERALL_ABSENCE_PCT") ?? 10;
    const maxClass = sMap.get("TA_MAX_CLASS_ABSENCE_PCT") ?? 15;

    const overallMap = new Map<
      string,
      { name: string; email: string; phone: string; total: number; present: number; late: number; absent: number }
    >();
    const perClassMap = new Map<
      string,
      { taName: string; classCode: string; campus: string; total: number; absent: number; late: number }
    >();

    for (const e of entries) {
      if (!e.userId || !e.user) continue;
      const isAbs = e.status === "ABSENT_EXCUSED" || e.status === "ABSENT_UNEXCUSED";

      const ov = overallMap.get(e.userId) || {
        name: e.user.fullName,
        email: e.user.email,
        phone: e.user.phone || "",
        total: 0,
        present: 0,
        late: 0,
        absent: 0,
      };
      ov.total++;
      if (e.status === "PRESENT") ov.present++;
      else if (e.status === "LATE") ov.late++;
      else if (isAbs) ov.absent++;
      overallMap.set(e.userId, ov);

      const ck = `${e.userId}_${e.classId}`;
      const pc = perClassMap.get(ck) || {
        taName: e.user.fullName,
        classCode: e.class.classCode,
        campus: e.class.campus.name,
        total: 0,
        absent: 0,
        late: 0,
      };
      pc.total++;
      if (isAbs) pc.absent++;
      if (e.status === "LATE") pc.late++;
      perClassMap.set(ck, pc);
    }

    const ws1 = wb.addWorksheet("TongHop_ChuyenCan_TG");
    ws1.addRow([
      "Trợ giảng",
      "Email",
      "SĐT",
      "Tổng ca dạy",
      "Có mặt",
      "Đi trễ",
      "Số ca vắng",
      "% Vắng / Tổng ca tất cả lớp",
      `Ngưỡng cho phép (${maxOverall}%)`,
    ]);
    for (const v of overallMap.values()) {
      const pct = v.total > 0 ? Number(((v.absent / v.total) * 100).toFixed(1)) : 0;
      ws1.addRow([
        v.name,
        v.email,
        v.phone,
        v.total,
        v.present,
        v.late,
        v.absent,
        `${pct}%`,
        pct > maxOverall ? "VƯỢT NGƯỠNG CẢNH BÁO" : "Đạt",
      ]);
    }
    ws1.getRow(1).font = { bold: true };

    const ws2 = wb.addWorksheet("ChiTiet_TungLop_TG");
    ws2.addRow([
      "Trợ giảng",
      "Cơ sở",
      "Mã lớp",
      "Tổng ca lớp này",
      "Đi trễ",
      "Số ca vắng lớp này",
      "% Vắng / Tổng ca lớp này",
      `Ngưỡng lớp (${maxClass}%)`,
    ]);
    for (const v of perClassMap.values()) {
      const pct = v.total > 0 ? Number(((v.absent / v.total) * 100).toFixed(1)) : 0;
      ws2.addRow([
        v.taName,
        v.campus,
        v.classCode,
        v.total,
        v.late,
        v.absent,
        `${pct}%`,
        pct > maxClass ? "VƯỢT NGƯỠNG" : "Đạt",
      ]);
    }
    ws2.getRow(1).font = { bold: true };
    filename = `BaoCao_ChuyenCan_TyLeVang_TG_${monthKey}.xlsx`;
  } else {
    return NextResponse.json({ error: "Tham số template hoặc report không hợp lệ" }, { status: 400 });
  }

  // Định dạng header in đậm
  const firstSheet = wb.worksheets[0];
  firstSheet.getRow(1).font = { bold: true };

  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
