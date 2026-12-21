/**
 * محلل CSV بسيط وقوي: يتعامل مع BOM، والفواصل (, أو ;)، والنصوص بين علامات تنصيص،
 * ورؤوس الأعمدة العربية بصيغها المختلفة — زي ما هي في ملفات الشيت الحقيقية.
 */

export type CsvTable = { headers: string[]; rows: string[][] };

function detectDelimiter(line: string): string {
  const commas = (line.match(/,/g) || []).length;
  const semis = (line.match(/;/g) || []).length;
  const tabs = (line.match(/\t/g) || []).length;
  if (tabs > commas && tabs > semis) return "\t";
  if (semis > commas) return ";";
  return ",";
}

export function parseCsv(raw: string): CsvTable {
  const text = raw.replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0) ?? "";
  const delim = detectDelimiter(firstLine);

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === delim) {
      row.push(field);
      field = "";
      continue;
    }
    if (ch === "\n") {
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
      continue;
    }
    if (ch === "\r") continue;
    field += ch;
  }
  row.push(field);
  rows.push(row);

  const cleaned = rows
    .map((r) => r.map((c) => c.trim()))
    .filter((r) => r.some((c) => c.length > 0));

  const headers = cleaned.shift() ?? [];
  return { headers, rows: cleaned };
}

/* ---------- مطابقة رؤوس الأعمدة العربية ---------- */

function norm(s: string): string {
  return s
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\u0621-\u064Aa-zA-Z0-9]/g, "")
    .trim();
}

export function findColumn(headers: string[], candidates: string[]): number {
  const normalized = headers.map(norm);
  for (const cand of candidates) {
    const c = norm(cand);
    const exact = normalized.findIndex((h) => h === c);
    if (exact >= 0) return exact;
  }
  for (const cand of candidates) {
    const c = norm(cand);
    const starts = normalized.findIndex((h) => h.startsWith(c) && h.length - c.length <= 6);
    if (starts >= 0) return starts;
  }
  for (const cand of candidates) {
    const c = norm(cand);
    const includes = normalized.findIndex((h) => h.includes(c));
    if (includes >= 0) return includes;
  }
  return -1;
}

export function parseNumber(value: string | undefined): number | null {
  if (value === undefined) return null;
  const cleaned = value.replace(/[٫]/g, ".").replace(/[^\d.-]/g, " ").trim();
  const first = cleaned.split(/\s+/)[0];
  if (!first || first === "." || first === "-") return null;
  const n = Number(first);
  return Number.isFinite(n) ? n : null;
}

export function parseBool(value: string | undefined): boolean {
  if (!value) return false;
  const v = norm(value).toLowerCase();
  return v === "true" || v === "1" || v === "نعم" || v === "صح" || v === "اكتملت";
}

/* ---------- صيغة ملف المعلمين ---------- */

export type TeacherRowRaw = {
  name: string;
  hourlyRate: number | null;
  studentsInSheet: number | null;
  recordedSessions: number | null;
  wageFromRows: number | null;
  wageWritten: number | null;
  warnings: string[];
};

export function parseTeachersCsv(table: CsvTable): TeacherRowRaw[] {
  const iName = findColumn(table.headers, ["اسم المعلم", "المعلم", "الاسم"]);
  const iRate = findColumn(table.headers, ["اجر الساعة", "أجر الساعة", "اجر الساعه"]);
  const iStudents = findColumn(table.headers, ["عدد الطلاب"]);
  const iRecorded = findColumn(table.headers, ["عدد الحصص المسجلة", "الحصص المسجلة"]);
  const iWageRows = findColumn(table.headers, ["اجمالي الراتب من صفوف الطلاب"]);
  const iWageWritten = findColumn(table.headers, ["اجمالي الراتب المكتوب", "اجمالي الراتب"]);

  return table.rows.map((r) => {
    const warnings: string[] = [];
    const name = (iName >= 0 ? r[iName] : "") || "";
    const rateRaw = iRate >= 0 ? r[iRate] : "";
    if (rateRaw && rateRaw.includes("/")) warnings.push("أجر الساعة فيه أكثر من قيمة — تم أخذ أول قيمة");
    const rate = parseNumber(rateRaw);
    return {
      name: name.trim(),
      hourlyRate: rate,
      studentsInSheet: iStudents >= 0 ? parseNumber(r[iStudents]) : null,
      recordedSessions: iRecorded >= 0 ? parseNumber(r[iRecorded]) : null,
      wageFromRows: iWageRows >= 0 ? parseNumber(r[iWageRows]) : null,
      wageWritten: iWageWritten >= 0 ? parseNumber(r[iWageWritten]) : null,
      warnings,
    };
  });
}

/* ---------- صيغة ملف الطلاب ---------- */

export type StudentRowRaw = {
  teacherName: string;
  studentName: string;
  scheduleText: string;
  hourlyRate: number | null;
  carriedSessions: number | null;
  monthlySessions: number | null;
  recordedSessions: number | null;
  totalMinutes: number | null;
  totalSessions: number | null;
  remainingSessions: number | null;
  completed: boolean;
  wage: number | null;
  gift: number | null;
  discount: number | null;
  warnings: string[];
};

export function parseStudentsCsv(table: CsvTable): StudentRowRaw[] {
  const iTName = findColumn(table.headers, ["اسم المعلم"]);
  const iSName = findColumn(table.headers, ["اسم الطالب"]);
  const iSchedule = findColumn(table.headers, ["موعد الحصة", "الموعد"]);
  const iRate = findColumn(table.headers, ["اجر الساعة"]);
  const iCarried = findColumn(table.headers, ["الحصص المرحلة", "المرحلة"]);
  const iMonthly = findColumn(table.headers, ["الحصص الشهرية", "الشهرية"]);
  const iRecorded = findColumn(table.headers, ["عدد الحصص المسجلة", "الحصص المسجلة"]);
  const iMinutes = findColumn(table.headers, ["اجمالي الدقائق", "الدقائق"]);
  const iTotal = findColumn(table.headers, ["اجمالي الحصص"]);
  const iRemaining = findColumn(table.headers, ["الحصص المتبقية", "المتبقية"]);
  const iCompleted = findColumn(table.headers, ["اكتملت"]);
  const iWage = findColumn(table.headers, ["الراتب"]);
  const iGift = findColumn(table.headers, ["هدية", "الهديه"]);
  const iDiscount = findColumn(table.headers, ["خصم"]);

  return table.rows.map((r) => {
    const warnings: string[] = [];
    const rateRaw = iRate >= 0 ? r[iRate] : "";
    if (rateRaw && rateRaw.includes("/")) warnings.push("أجر الساعة فيه أكثر من قيمة — تم أخذ أول قيمة");
    const studentName = ((iSName >= 0 ? r[iSName] : "") || "").trim();
    if (studentName.includes("دقيقة") || studentName.includes("دقيقه")) {
      warnings.push("المدة مكتوبة داخل الاسم — راجعها قبل الحفظ");
    }
    return {
      teacherName: ((iTName >= 0 ? r[iTName] : "") || "").trim(),
      studentName,
      scheduleText: ((iSchedule >= 0 ? r[iSchedule] : "") || "").trim(),
      hourlyRate: parseNumber(rateRaw),
      carriedSessions: iCarried >= 0 ? parseNumber(r[iCarried]) : null,
      monthlySessions: iMonthly >= 0 ? parseNumber(r[iMonthly]) : null,
      recordedSessions: iRecorded >= 0 ? parseNumber(r[iRecorded]) : null,
      totalMinutes: iMinutes >= 0 ? parseNumber(r[iMinutes]) : null,
      totalSessions: iTotal >= 0 ? parseNumber(r[iTotal]) : null,
      remainingSessions: iRemaining >= 0 ? parseNumber(r[iRemaining]) : null,
      completed: iCompleted >= 0 ? parseBool(r[iCompleted]) : false,
      wage: iWage >= 0 ? parseNumber(r[iWage]) : null,
      gift: iGift >= 0 ? parseNumber(r[iGift]) : null,
      discount: iDiscount >= 0 ? parseNumber(r[iDiscount]) : null,
      warnings,
    };
  });
}
