export const MONTHS_AR = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

export const WEEKDAYS_AR = [
  "الأحد",
  "الاثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
];

/** تحويل قيمة numeric (نص) لرقم آمن */
export function toNum(v: unknown): number {
  if (v === null || v === undefined) return 0;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** فلوس بالجنيه المصري */
export function egp(v: unknown, opts?: { compact?: boolean }): string {
  const n = toNum(v);
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n);
  return opts?.compact ? formatted : `${formatted} ج.م`;
}

/** YYYY-MM -> نوفمبر 2026 */
export function monthLabel(month: string): string {
  const [y, m] = month.split("-");
  const idx = Number(m) - 1;
  return `${MONTHS_AR[idx] ?? month} ${y}`;
}

/** YYYY-MM-DD -> 12 نوفمبر 2026 */
export function dateLabel(date: string): string {
  const parts = date.split("-");
  if (parts.length !== 3) return date;
  const idx = Number(parts[1]) - 1;
  return `${Number(parts[2])} ${MONTHS_AR[idx] ?? parts[1]} ${parts[0]}`;
}

/** HH:MM -> 8:30 م / 8:30 ص */
export function timeLabel(time: string): string {
  const [hStr, m] = time.split(":");
  const h = Number(hStr);
  if (!Number.isFinite(h)) return time;
  const period = h < 12 ? "ص" : "م";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

/** تاريخ اليوم بتوقيت مصر بصيغة YYYY-MM-DD */
export function todayEgypt(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** الشهر الحالي بتوقيت مصر YYYY-MM */
export function currentMonthEgypt(): string {
  return todayEgypt().slice(0, 7);
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function weekdayOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export const SESSION_STATUS_LABEL: Record<string, string> = {
  scheduled: "مجدولة",
  done: "تمت",
  excused_absent: "غياب بعذر",
  absent: "غياب بدون عذر",
  postponed: "مؤجّلة",
  cancelled: "ملغاة",
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  prepaid: "مقدم",
  postpaid: "مؤخر",
  late: "متأخر",
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cash: "كاش",
  vodafone: "فودافون كاش",
  instapay: "إنستاباي",
  other: "أخرى",
};

export const STUDENT_STATUS_LABEL: Record<string, string> = {
  active: "شغّال",
  suspended: "موقوف",
  disabled: "معطّل",
};

export const ROLE_LABEL: Record<string, string> = {
  manager: "مدير",
  supervisor: "مشرف",
  teacher: "معلم",
  parent: "ولي أمر",
};
