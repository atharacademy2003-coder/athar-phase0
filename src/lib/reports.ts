import { timeLabel } from "@/lib/format";

export type ReportType = "hifz" | "foundation";

export const REPORT_TYPES: { key: ReportType; label: string }[] = [
  { key: "hifz", label: "حلقة تحفيظ قرآن" },
  { key: "foundation", label: "حلقة تأسيس قراءة وكتابة" },
];

export const REPORT_FIELDS: Record<ReportType, { key: string; label: string; hint?: string }[]> = {
  hifz: [
    { key: "tilawa", label: "التسميع", hint: "من سورة… إلى سورة…" },
    { key: "muraja", label: "المراجعة" },
    { key: "hifz", label: "ما تم حفظه" },
    { key: "tajweed", label: "التجويد" },
    { key: "adhkar", label: "الأذكار" },
    { key: "notes", label: "ملاحظات المعلم" },
  ],
  foundation: [
    { key: "reading", label: "القراءة" },
    { key: "writing", label: "الكتابة" },
    { key: "muraja", label: "المراجعة" },
    { key: "notes", label: "ملاحظات المعلم" },
  ],
};

export const ATTENDANCE_LABEL: Record<string, string> = {
  present: "حضر",
  absent: "غياب بدون عذر",
  excused_absent: "غياب بعذر",
  postponed: "تم التأجيل",
};

/** نص التقرير اللي بيتبعت لولي الأمر على واتساب */
export function buildReportMessage(input: {
  academyName: string;
  studentName: string;
  teacherName: string;
  date: string;
  minutes: number;
  attendance: string;
  reportType: ReportType;
  fields: Record<string, string>;
}): string {
  const lines: string[] = [];
  lines.push(`*${input.academyName}*`);
  lines.push(`تقرير حصة — ${input.studentName}`);
  lines.push("");
  lines.push(`🗓 التاريخ: ${input.date}`);
  lines.push(`⏱ المدة: ${input.minutes} دقيقة`);
  lines.push(`✅ الحضور: ${ATTENDANCE_LABEL[input.attendance] ?? input.attendance}`);
  const defs = REPORT_FIELDS[input.reportType] ?? REPORT_FIELDS.hifz;
  const body: string[] = [];
  for (const f of defs) {
    const v = (input.fields[f.key] ?? "").trim();
    if (!v) continue; // الحقل الفاضي بيتشال من الرسالة
    body.push(`• ${f.label}: ${v}`);
  }
  if (body.length > 0) {
    lines.push("");
    lines.push(...body);
  }
  lines.push("");
  lines.push(`المعلم: ${input.teacherName}`);
  return lines.join("\n");
}

export function reportPreviewLine(date: string, startTime: string): string {
  return `${date} · ${timeLabel(startTime)}`;
}
