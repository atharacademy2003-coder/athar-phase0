/**
 * حسابات الأكاديمية — قواعد محمد زي ما هي، ومكانها واحد عشان الأرقام ما تختلفش بين شاشة وشاشة.
 */

export type Stage = "none" | "begun" | "verge" | "ended";

export type PkgRow = {
  id: number;
  month: string;
  sessionsCount: number;
  carriedIn: number;
  price: number;
  netPaid: number;
};

export const COUNTED_STATUSES = ["done", "absent"] as const;

/** الحصة بتتحسب على الباقة (وتتاخد من الباقة وتتحسب للمعلم) امتى؟ */
export function isCounted(status: string): boolean {
  return status === "done" || status === "absent";
}

/** الغياب بعذر: مش بيتخصم ومش بيتحسب للمعلم */
export function isPaid(status: string): boolean {
  return status === "done" || status === "absent";
}

export function capacityOf(p: { sessionsCount: number; carriedIn: number }): number {
  return Math.max(0, p.sessionsCount) + Math.max(0, p.carriedIn);
}

/**
 * حالة الباقة من عدد الحصص المستهلكة:
 * 8 حصص → بدأ لحد 6، على وشك عند 7، انتهى عند 8
 * 12 حصة → بدأ لحد 10، على وشك عند 11، انتهى عند 12
 */
export function stageOf(consumed: number, capacity: number): Stage {
  if (capacity <= 0) return "none";
  if (consumed >= capacity) return "ended";
  if (consumed >= capacity - 1) return "verge";
  return "begun";
}

/**
 * توزيع الحصص المحسوبة على الباقات: الأقدم الأول (المرحّل بيتاكل الأول).
 * بيرجّع لكل باقة: السعة، المستهلك، المتبقي، والحالة.
 */
export function allocate(
  pkgs: PkgRow[],
  totalCounted: number,
): Map<number, { capacity: number; consumed: number; remaining: number; stage: Stage }> {
  const out = new Map<number, { capacity: number; consumed: number; remaining: number; stage: Stage }>();
  let left = Math.max(0, totalCounted);
  const sorted = [...pkgs].sort((a, b) => a.month.localeCompare(b.month));
  for (const p of sorted) {
    const capacity = capacityOf(p);
    const consumed = Math.min(left, capacity);
    left -= consumed;
    out.set(p.id, {
      capacity,
      consumed,
      remaining: Math.max(0, capacity - consumed),
      stage: stageOf(consumed, capacity),
    });
  }
  return out;
}

export type PaidState = "paid" | "partial" | "unpaid";

/** مدفوعة؟ من المدفوعات المسجلة، مش من وجود سعر */
export function paidState(price: number, netPaid: number): PaidState {
  if (netPaid <= 0) return "unpaid";
  if (price > 0 && netPaid + 0.001 < price) return "partial";
  return "paid";
}

/** أجر المعلم للحصة: أجر الساعة × المدة الفعلية */
export function payFor(minutes: number, hourlyRate: number): number {
  const m = Number(minutes) || 0;
  const r = Number(hourlyRate) || 0;
  return Math.round(((m / 60) * r + Number.EPSILON) * 100) / 100;
}

export function addMonths(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthBounds(month: string): { start: string; end: string } {
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start, end: `${month}-${String(last).padStart(2, "0")}` };
}

/** أرقام الموبايل لواتساب: 010… → 2010… */
export function waNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let d = String(phone).replace(/[^\d]/g, "");
  if (!d) return null;
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = `20${d.slice(1)}`;
  else if (d.length === 10 && d.startsWith("1")) d = `20${d}`;
  return d.length >= 10 ? d : null;
}
