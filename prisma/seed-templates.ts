import { PrismaClient } from "@prisma/client";
import { DEFAULT_EXAM_TEMPLATES } from "../src/lib/exam-templates";

const prisma = new PrismaClient();

async function main() {
  for (const t of DEFAULT_EXAM_TEMPLATES) {
    await prisma.examTemplate.upsert({
      where: { code: t.code },
      update: { name: t.name, description: t.description, structureJson: JSON.stringify(t.structure) },
      create: {
        code: t.code,
        name: t.name,
        description: t.description,
        structureJson: JSON.stringify(t.structure),
      },
    });
  }

  const academic = await prisma.user.findFirst({ where: { role: "ACADEMIC_AFFAIRS" } });
  const campCount = await prisma.parentCallCampaign.count();
  if (campCount === 0 && academic) {
    const due = new Date();
    due.setDate(due.getDate() + 7);
    await prisma.parentCallCampaign.create({
      data: {
        title: `Gọi Phụ huynh báo cáo tình hình học tập Tháng ${due.getMonth() + 1}/${due.getFullYear()}`,
        monthKey: due.toISOString().slice(0, 7),
        dueAt: due,
        note: "Trao đổi chuyên cần, tiến độ BTVN và điểm kiểm tra tháng vừa qua với Ba/Mẹ học sinh.",
        createdById: academic.id,
      },
    });
  }

  // Gắn 1 đợt thi Cuối khóa dùng Mẫu 4 cho 5 lớp đầu để test bảng điểm chi tiết ngay
  const mau4 = await prisma.examTemplate.findUnique({ where: { code: "MAU_4_PHAN" } });
  if (mau4) {
    const sampleClasses = await prisma.class.findMany({ take: 5, orderBy: { classCode: "asc" } });
    for (const c of sampleClasses) {
      const exists = await prisma.exam.findFirst({
        where: { classId: c.id, templateId: mau4.id },
      });
      if (!exists) {
        await prisma.exam.create({
          data: {
            classId: c.id,
            title: "Thi Cuối khóa Học kỳ I (Mẫu 4 phần)",
            examType: "FINAL",
            templateId: mau4.id,
            examDate: new Date(),
            maxScore: 10,
          },
        });
      }
    }
  }

  console.log("Seeded 4 exam templates & sample parent call campaign!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
