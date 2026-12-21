import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  packageCounters,
  packagePayments,
  packages,
  parents,
  sessions,
  settings,
  students,
  teacherMonthlyRates,
  teachers,
} from "@/db/schema";
import { allocate, paidState, type PaidState, type Stage } from "@/lib/academics";
import { toNum } from "@/lib/format";

export type Rules = { recordWindowHours: number; closeAfterDays: number; currency: string };

export async function getRules(): Promise<Rules> {
  const rows = await db.select().from(settings).where(eq(settings.key, "rules")).limit(1);
  const v = (rows[0]?.value ?? {}) as Partial<Rules>;
  return {
    recordWindowHours: typeof v.recordWindowHours === "number" ? v.recordWindowHours : 6,
    closeAfterDays: typeof v.closeAfterDays === "number" ? v.closeAfterDays : 1,
    currency: v.currency ?? "EGP",
  };
}

export async function getAcademyName(): Promise<string> {
  const rows = await db.select().from(settings).where(eq(settings.key, "academy")).limit(1);
  return (rows[0]?.value as { name?: string } | undefined)?.name ?? "أكاديمية أثر";
}

export async function teacherForUser(userId: number) {
  const rows = await db.select().from(teachers).where(eq(teachers.userId, userId)).limit(1);
  return rows[0] ?? null;
}

export type FinancePackage = {
  id: number;
  month: string;
  sessionsCount: number;
  carriedIn: number;
  price: number;
  netPaid: number;
  capacity: number;
  consumed: number;
  remaining: number;
  stage: Stage;
  paid: PaidState;
  lastDate: string | null;
};

export type StudentFinance = {
  id: number;
  name: string;
  status: string;
  paymentMode: string;
  teacherId: number | null;
  teacherName: string;
  parentName: string | null;
  parentPhone: string | null;
  packages: FinancePackage[];
  totalPrice: number;
  totalPaid: number;
  dueNow: boolean;
  dueReason: string | null;
};

/**
 * صورة الفلوس لكل الطلاب: الباقات + المدفوعات + توزيع الحصص.
 * كل الحساب في مكان واحد عشان الشاشات ما تختلفش.
 */
export async function financeSnapshot(opts?: { month?: string }): Promise<StudentFinance[]> {
  const studentRows = await db
    .select({
      id: students.id,
      name: students.name,
      status: students.status,
      paymentMode: students.paymentMode,
      teacherId: students.teacherId,
      teacherName: teachers.name,
      parentName: parents.name,
      parentPhone: parents.phone,
    })
    .from(students)
    .leftJoin(teachers, eq(teachers.id, students.teacherId))
    .leftJoin(parents, eq(parents.id, students.parentId));

  const pkgRows = await db
    .select({
      id: packages.id,
      studentId: packages.studentId,
      month: packages.month,
      sessionsCount: packages.sessionsCount,
      price: packages.price,
    })
    .from(packages);

  const counterRows = await db.select().from(packageCounters);
  const carriedByPkg = new Map(counterRows.map((c) => [c.packageId, c.carriedIn]));

  const payRows = await db
    .select({ packageId: packagePayments.packageId, amount: packagePayments.amount })
    .from(packagePayments);

  const paidByPkg = new Map<number, number>();
  for (const p of payRows) {
    paidByPkg.set(p.packageId, (paidByPkg.get(p.packageId) ?? 0) + Number(p.amount ?? 0));
  }

  const countedRows = await db
    .select({ studentId: sessions.studentId, total: sql<number>`count(*)::int` })
    .from(sessions)
    .where(and(isNotNull(sessions.countedAt), inArray(sessions.status, ["done", "absent"])))
    .groupBy(sessions.studentId);
  const countedByStudent = new Map(countedRows.map((r) => [r.studentId, r.total]));

  const lastRows = await db
    .select({ studentId: sessions.studentId, month: sql<string>`substring(${sessions.date} from 1 for 7)`, lastDate: sql<string>`max(${sessions.date})` })
    .from(sessions)
    .where(and(isNotNull(sessions.countedAt), inArray(sessions.status, ["done", "absent"])))
    .groupBy(sessions.studentId, sql`substring(${sessions.date} from 1 for 7)`);
  const lastByKey = new Map(lastRows.map((r) => [`${r.studentId}|${r.month}`, r.lastDate]));

  const byStudent = new Map<number, typeof pkgRows>();
  for (const p of pkgRows) {
    const list = byStudent.get(p.studentId) ?? [];
    list.push(p);
    byStudent.set(p.studentId, list);
  }

  const today = new Date().toISOString().slice(0, 7);

  return studentRows.map((s) => {
    const raw = byStudent.get(s.id) ?? [];
    const pkgBase = raw.map((p) => ({
      id: p.id,
      month: p.month,
      sessionsCount: p.sessionsCount,
      carriedIn: carriedByPkg.get(p.id) ?? 0,
      price: toNum(p.price),
      netPaid: paidByPkg.get(p.id) ?? 0,
    }));
    const alloc = allocate(pkgBase, countedByStudent.get(s.id) ?? 0);
    const list: FinancePackage[] = pkgBase
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((p) => {
        const a = alloc.get(p.id) ?? { capacity: 0, consumed: 0, remaining: 0, stage: "none" as Stage };
        return { ...p, ...a, paid: paidState(p.price, p.netPaid), lastDate: lastByKey.get(`${s.studentId}|${p.month}`) ?? null };
      });

    const totalPrice = list.reduce((acc, p) => acc + p.price, 0);
    const totalPaid = list.reduce((acc, p) => acc + p.netPaid, 0);

    let dueReason: string | null = null;
    for (const p of list) {
      if (p.stage === "ended" && p.paid !== "paid") {
        dueReason = `خلصت باقة ${p.month}`;
        break;
      }
    }
    if (!dueReason) {
      const oldUnpaid = list.find((p) => p.month < today && p.paid === "unpaid" && p.capacity > 0);
      if (oldUnpaid) dueReason = `باقة ${oldUnpaid.month} لسه مش مدفوعة`;
    }

    return {
      ...s,
      teacherName: s.teacherName ?? "—",
      packages: list,
      totalPrice,
      totalPaid,
      dueNow: Boolean(dueReason),
      dueReason,
    };
  });
}

export async function currentRates(month: string): Promise<Map<number, number>> {
  const rows = await db.select().from(teacherMonthlyRates).where(eq(teacherMonthlyRates.month, month));
  return new Map(rows.map((r) => [r.teacherId, Number(r.hourlyRate ?? 0)]));
}
