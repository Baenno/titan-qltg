import nodemailer from "nodemailer";
import { prisma } from "./prisma";

interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Gửi email qua SMTP nếu đã cấu hình trong .env;
 * Nếu chưa cấu hình (môi trường chạy thử local), tự động lưu vào bảng EmailLog
 * với trạng thái SIMULATED để Admin / Phòng Giáo vụ kiểm tra trực tiếp trên web.
 */
export async function sendSystemEmail(input: SendEmailInput): Promise<{ sent: boolean; status: string }> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const from = process.env.SMTP_FROM || "TITAN EDUCATION <no-reply@qltg.local>";

  if (!host || !user || !pass) {
    await prisma.emailLog.create({
      data: {
        toEmail: input.to,
        subject: input.subject,
        body: input.text,
        status: "SIMULATED",
      },
    });
    return { sent: true, status: "SIMULATED" };
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });

    await prisma.emailLog.create({
      data: {
        toEmail: input.to,
        subject: input.subject,
        body: input.text,
        status: "SENT",
      },
    });
    return { sent: true, status: "SENT" };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Unknown SMTP error";
    await prisma.emailLog.create({
      data: {
        toEmail: input.to,
        subject: input.subject,
        body: input.text,
        status: "FAILED",
        errorMessage,
      },
    });
    return { sent: false, status: "FAILED" };
  }
}
