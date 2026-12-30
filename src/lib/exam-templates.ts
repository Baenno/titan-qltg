export interface ExamQuestionDef {
  key: string;
  label: string;
  maxScore: number;
}

export interface ExamSectionDef {
  key: string;
  label: string;
  summaryLabel: string;
  color: string; // orange | pink | amber | sky
  questions: ExamQuestionDef[];
}

export interface ExamTemplateStructure {
  maxScore: number;
  sections: ExamSectionDef[];
}

export const DEFAULT_EXAM_TEMPLATES: Array<{
  code: string;
  name: string;
  description: string;
  structure: ExamTemplateStructure;
}> = [
  {
    code: "MAU_TN_20",
    name: "Mẫu 1: 100% Trắc nghiệm (20 câu)",
    description: "20 câu Trắc nghiệm, mỗi câu 0,5 điểm (Tổng 10 điểm)",
    structure: {
      maxScore: 10,
      sections: [
        {
          key: "tn",
          label: "TRẮC NGHIỆM",
          summaryLabel: "Trắc nghiệm",
          color: "orange",
          questions: Array.from({ length: 20 }, (_, i) => ({
            key: `tn_${i + 1}`,
            label: String(i + 1),
            maxScore: 0.5,
          })),
        },
      ],
    },
  },
  {
    code: "MAU_TL_10",
    name: "Mẫu 2: 100% Tự luận (10 ý)",
    description: "10 ý Tự luận: 1a, 1b, 1c, 2a, 2b, 3, 4a, 4b, 4c, 5 (mỗi ý 1 điểm)",
    structure: {
      maxScore: 10,
      sections: [
        {
          key: "tl",
          label: "TỰ LUẬN",
          summaryLabel: "Tự luận",
          color: "sky",
          questions: ["1a", "1b", "1c", "2a", "2b", "3", "4a", "4b", "4c", "5"].map((lbl) => ({
            key: `tl_${lbl}`,
            label: lbl,
            maxScore: 1,
          })),
        },
      ],
    },
  },
  {
    code: "MAU_TN_TL",
    name: "Mẫu 3: Trắc nghiệm (2đ) + Tự luận (8đ)",
    description: "8 câu Trắc nghiệm (0,25đ) + 11 ý Tự luận 1a..6 (Tổng 8đ)",
    structure: {
      maxScore: 10,
      sections: [
        {
          key: "tn",
          label: "TRẮC NGHIỆM",
          summaryLabel: "Trắc nghiệm",
          color: "orange",
          questions: Array.from({ length: 8 }, (_, i) => ({
            key: `tn_${i + 1}`,
            label: String(i + 1),
            maxScore: 0.25,
          })),
        },
        {
          key: "tl",
          label: "TỰ LUẬN",
          summaryLabel: "Tự luận",
          color: "sky",
          questions: [
            { key: "tl_1a", label: "1a", maxScore: 1 },
            { key: "tl_1b", label: "1b", maxScore: 1 },
            { key: "tl_2a", label: "2a", maxScore: 1 },
            { key: "tl_2b", label: "2b", maxScore: 1 },
            { key: "tl_3a", label: "3a", maxScore: 0.5 },
            { key: "tl_3b", label: "3b", maxScore: 0.5 },
            { key: "tl_4a", label: "4a", maxScore: 0.5 },
            { key: "tl_4b", label: "4b", maxScore: 0.5 },
            { key: "tl_5a", label: "5a", maxScore: 0.75 },
            { key: "tl_5b", label: "5b", maxScore: 0.75 },
            { key: "tl_6", label: "6", maxScore: 0.5 },
          ],
        },
      ],
    },
  },
  {
    code: "MAU_4_PHAN",
    name: "Mẫu 4: 4 phần (TN 3đ + Đ/S 2đ + ĐĐS 2đ + TL 3đ)",
    description: "12 câu Nhiều lựa chọn (0,25đ) + 2 câu Đúng/Sai (1đ) + 4 câu Điền đáp số (0,5đ) + 5 ý Tự luận (19a..20c)",
    structure: {
      maxScore: 10,
      sections: [
        {
          key: "nlc",
          label: "NHIỀU LỰA CHỌN",
          summaryLabel: "Trắc nghiệm",
          color: "orange",
          questions: Array.from({ length: 12 }, (_, i) => ({
            key: `q_${i + 1}`,
            label: String(i + 1),
            maxScore: 0.25,
          })),
        },
        {
          key: "ds",
          label: "ĐÚNG SAI",
          summaryLabel: "Đúng/Sai",
          color: "pink",
          questions: [
            { key: "q_13", label: "13", maxScore: 1 },
            { key: "q_14", label: "14", maxScore: 1 },
          ],
        },
        {
          key: "dds",
          label: "ĐIỀN ĐÁP SỐ",
          summaryLabel: "Điền đáp số",
          color: "amber",
          questions: [
            { key: "q_15", label: "15", maxScore: 0.5 },
            { key: "q_16", label: "16", maxScore: 0.5 },
            { key: "q_17", label: "17", maxScore: 0.5 },
            { key: "q_18", label: "18", maxScore: 0.5 },
          ],
        },
        {
          key: "tl",
          label: "TỰ LUẬN",
          summaryLabel: "Tự luận",
          color: "sky",
          questions: [
            { key: "q_19a", label: "19a", maxScore: 0.5 },
            { key: "q_19b", label: "19b", maxScore: 0.5 },
            { key: "q_20a", label: "20a", maxScore: 0.75 },
            { key: "q_20b", label: "20b", maxScore: 0.75 },
            { key: "q_20c", label: "20c", maxScore: 0.5 },
          ],
        },
      ],
    },
  },
  {
    code: "MAU_TN_DS_TL",
    name: "Mẫu 5: Toán 10 (TN 3đ + Đ/S 4đ + Tự luận 3đ)",
    description: "12 câu Trắc nghiệm (0,25đ) + 4 câu Đúng/Sai (1đ) + 6 ý Tự luận (0,5đ)",
    structure: {
      maxScore: 10,
      sections: [
        {
          key: "nlc",
          label: "TRẮC NGHIỆM",
          summaryLabel: "Trắc nghiệm",
          color: "orange",
          questions: Array.from({ length: 12 }, (_, i) => ({
            key: `q_${i + 1}`,
            label: String(i + 1),
            maxScore: 0.25,
          })),
        },
        {
          key: "ds",
          label: "ĐÚNG SAI",
          summaryLabel: "Đúng/Sai",
          color: "pink",
          questions: [13, 14, 15, 16].map((n) => ({
            key: `q_${n}`,
            label: String(n),
            maxScore: 1,
          })),
        },
        {
          key: "tl",
          label: "TỰ LUẬN",
          summaryLabel: "Tự luận",
          color: "sky",
          questions: ["17a", "17b", "18a", "18b", "19a", "19b"].map((lbl) => ({
            key: `tl_${lbl}`,
            label: lbl,
            maxScore: 0.5,
          })),
        },
      ],
    },
  },
  {
    code: "MAU_TN_DS_TLN",
    name: "Mẫu 6: Khối 12 (TN 3đ + Đ/S 4đ + Trả lời ngắn 3đ)",
    description: "12 câu Trắc nghiệm (0,25đ) + 4 câu Đúng/Sai (1đ) + 6 câu Trả lời ngắn (0,5đ)",
    structure: {
      maxScore: 10,
      sections: [
        {
          key: "nlc",
          label: "TRẮC NGHIỆM",
          summaryLabel: "Trắc nghiệm",
          color: "orange",
          questions: Array.from({ length: 12 }, (_, i) => ({
            key: `q_${i + 1}`,
            label: String(i + 1),
            maxScore: 0.25,
          })),
        },
        {
          key: "ds",
          label: "ĐÚNG SAI",
          summaryLabel: "Đúng/Sai",
          color: "pink",
          questions: [13, 14, 15, 16].map((n) => ({
            key: `q_${n}`,
            label: String(n),
            maxScore: 1,
          })),
        },
        {
          key: "tln",
          label: "TRẢ LỜI NGẮN",
          summaryLabel: "Trả lời ngắn",
          color: "amber",
          questions: [17, 18, 19, 20, 21, 22].map((n) => ({
            key: `q_${n}`,
            label: String(n),
            maxScore: 0.5,
          })),
        },
      ],
    },
  },
  {
    code: "MAU_DDS_IQ",
    name: "Mẫu 7: Toán IQ (100% Điền đáp số - 20 câu)",
    description: "20 câu Điền đáp số, mỗi câu 0,5 điểm (Tổng 10 điểm)",
    structure: {
      maxScore: 10,
      sections: [
        {
          key: "dds",
          label: "ĐIỀN ĐÁP SỐ",
          summaryLabel: "Điền đáp số",
          color: "amber",
          questions: Array.from({ length: 20 }, (_, i) => ({
            key: `dds_${i + 1}`,
            label: String(i + 1),
            maxScore: 0.5,
          })),
        },
      ],
    },
  },
];

export function parseTemplateStructure(json: string): ExamTemplateStructure {
  try {
    return JSON.parse(json) as ExamTemplateStructure;
  } catch {
    return DEFAULT_EXAM_TEMPLATES[0].structure;
  }
}

export function computeSectionMax(sec: ExamSectionDef): number {
  return Number(sec.questions.reduce((acc, q) => acc + q.maxScore, 0).toFixed(2));
}

export function computeScoreFromDetails(
  structure: ExamTemplateStructure,
  details: Record<string, number | null | undefined>
): { total: number; bySection: Record<string, number>; hasAny: boolean } {
  let total = 0;
  let hasAny = false;
  const bySection: Record<string, number> = {};

  for (const sec of structure.sections) {
    let secSum = 0;
    for (const q of sec.questions) {
      const val = details[q.key];
      if (val !== undefined && val !== null && !Number.isNaN(Number(val))) {
        hasAny = true;
        secSum += Number(val);
      }
    }
    bySection[sec.key] = Number(secSum.toFixed(2));
    total += secSum;
  }

  return { total: Number(total.toFixed(2)), bySection, hasAny };
}
