import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const auth = await requireRole();
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const template = searchParams.get("template");
  const report = searchParams.get("report");
  const classId = searchParams.get("classId");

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
