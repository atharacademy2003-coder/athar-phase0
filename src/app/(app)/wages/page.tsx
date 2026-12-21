import Link from "next/link";
import { and, eq, gte, isNotNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { sessions, teacherAdjustments, teachers, trialSessions } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { currentRates } from "@/lib/queries";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { currentMonthEgypt, monthLabel } from "@/lib/format";
import { payFor } from "@/lib/academics";

export const dynamic = "force-dynamic";

export default async function WagesPage({ searchParams }: { searchParams: Promise<{ month?: string; q?: string }> }) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "wages");

  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : currentMonthEgypt();
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const end = `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;

  const q = (sp.q ?? "").trim();
  const teacherRows = q
    ? await db
        .select({ id: teachers.id, name: teachers.name })
        .from(teachers)
        .where(sql`exists (select 1 from students st where st.teacher_id = ${teachers.id} and st.name like ${`%${q}%`})`)
        .orderBy(teachers.name)
    : await db.select({ id: teachers.id, name: teachers.name }).from(teachers).orderBy(teachers.name);

  const sessionRows = await db
    .select({
      teacherId: sessions.teacherId,
      count: sql<number>`count(*)::int`,
      minutes: sql<number>`coalesce(sum(${sessions.minutes}),0)::int`,
    })
    .from(sessions)
    .where(and(gte(sessions.date, start), lte(sessions.date, end), isNotNull(sessions.countedAt)))
    .groupBy(sessions.teacherId);
  const byTeacher = new Map(sessionRows.map((r) => [r.teacherId, r]));

  const rates = await currentRates(month);

  const trialRows = await db
    .select({ teacherId: trialSessions.teacherId, amount: sql<number>`coalesce(sum(${trialSessions.amount}),0)` })
    .from(trialSessions)
    .where(and(gte(trialSessions.date, start), lte(trialSessions.date, end)))
    .groupBy(trialSessions.teacherId);
  const trials = new Map(trialRows.map((r) => [r.teacherId, Number(r.amount)]));

  const adjRows = await db
    .select({ teacherId: teacherAdjustments.teacherId, kind: teacherAdjustments.kind, amount: sql<number>`coalesce(sum(${teacherAdjustments.amount}),0)` })
    .from(teacherAdjustments)
    .where(eq(teacherAdjustments.month, month))
    .groupBy(teacherAdjustments.teacherId, teacherAdjustments.kind);
  const gifts = new Map<number, number>();
  const deductions = new Map<number, number>();
  for (const a of adjRows) {
    const target = a.kind === "deduction" ? deductions : gifts;
    target.set(a.teacherId, (target.get(a.teacherId) ?? 0) + Number(a.amount));
  }

  const rows = teacherRows.map((t) => {
    const s = byTeacher.get(t.id);
    const rate = rates.get(t.id) ?? 0;
    const minutes = s?.minutes ?? 0;
    const pay = payFor(minutes, rate);
    const trial = trials.get(t.id) ?? 0;
    const gift = gifts.get(t.id) ?? 0;
    const ded = deductions.get(t.id) ?? 0;
    return { ...t, rate, count: s?.count ?? 0, minutes, pay, trial, gift, ded, total: pay + trial + gift - ded };
  }).sort((a, b) => b.total - a.total);

  const grand = rows.reduce((acc, r) => acc + r.total, 0);
  const totalSessions = rows.reduce((acc, r) => acc + r.count, 0);

  return (
    <div className="space-y-5">
      <PageHeader icon="🧾" title="أجور المعلمين" subtitle={`${monthLabel(month)} — أجر الساعة × المدة الفعلية للحصص المحسوبة.`} />

      <Card title="الشهر">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <input name="q" defaultValue={q} placeholder="ابحث باسم الطالب" className="field !max-w-72" />
          <input type="month" name="month" defaultValue={month} className="field !max-w-52" />
          <button className="btn btn-primary">اعرض</button>
        </form>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="إجمالي الأجور" value={`${Math.round(grand)} ج.م`} icon="💰" tone="gold" />
        <StatCard label="حصص محسوبة" value={totalSessions} icon="✅" tone="ok" />
        <StatCard label="معلمين لهم أجر" value={rows.filter((r) => r.total > 0).length} icon="🧑‍🏫" />
      </div>

      {rows.length === 0 ? <EmptyState title="مفيش معلمين" icon="🧾" /> : (
        <Card title="التفصيل">
          <div className="space-y-2">
            {rows.map((r) => (
              <div key={r.id} className="rounded-2xl border border-line px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`/teachers/${r.id}`} className="font-bold text-brand">{r.name}</Link>
                  <span className="num text-lg font-extrabold text-brand">{Math.round(r.total)} ج.م</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1 text-xs">
                  <Badge tone="neutral">{r.count} حصة</Badge>
                  <Badge tone="neutral">{r.minutes} دقيقة</Badge>
                  <Badge tone="neutral">أجر الساعة {r.rate}</Badge>
                  {r.trial ? <Badge tone="gold">حصة تجريبية {r.trial}</Badge> : null}
                  {r.gift ? <Badge tone="ok">هدية {r.gift}</Badge> : null}
                  {r.ded ? <Badge tone="danger">خصم {r.ded}</Badge> : null}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
