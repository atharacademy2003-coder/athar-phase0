import Link from "next/link";
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { packages, sessions, students, teachers } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { ensureDailyBackup } from "@/lib/backup";
import { egp, monthLabel, currentMonthEgypt, todayEgypt, dateLabel, timeLabel } from "@/lib/format";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { seedDemoAction } from "@/actions/data";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string }>;
}) {
  const sp = await searchParams;
  const user = await getSessionUser();
  const month = currentMonthEgypt();
  const today = todayEgypt();

  // الباك أب التلقائي اليومي — بيتأكد مرة واحدة في اليوم
  const backup = await ensureDailyBackup().catch(() => ({ created: false }));

  const [studentsCount] = await db
    .select({ total: sql<number>`count(*)::int`, active: sql<number>`count(*) filter (where status = 'active')::int` })
    .from(students);
  const [teachersCount] = await db
    .select({ total: sql<number>`count(*)::int`, active: sql<number>`count(*) filter (where status = 'active')::int` })
    .from(teachers);

  const todaySessions = await db
    .select({
      id: sessions.id,
      date: sessions.date,
      startTime: sessions.startTime,
      minutes: sessions.minutes,
      status: sessions.status,
      countedAt: sessions.countedAt,
      studentName: students.name,
      teacherName: teachers.name,
    })
    .from(sessions)
    .leftJoin(students, eq(students.id, sessions.studentId))
    .leftJoin(teachers, eq(teachers.id, sessions.teacherId))
    .where(eq(sessions.date, today))
    .orderBy(sessions.startTime);

  const [unCounted] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(sessions)
    .where(and(eq(sessions.status, "done"), isNull(sessions.countedAt)));

  const [missed] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(sessions)
    .where(and(eq(sessions.status, "scheduled"), lt(sessions.date, today)));

  const monthPackages = await db
    .select({
      id: packages.id,
      month: packages.month,
      sessionsCount: packages.sessionsCount,
      price: packages.price,
      paymentStatus: packages.paymentStatus,
      status: packages.status,
      studentName: students.name,
    })
    .from(packages)
    .leftJoin(students, eq(students.id, packages.studentId))
    .where(eq(packages.month, month));

  const latePackages = monthPackages.filter((p) => p.paymentStatus === "late");
  const monthRevenue = monthPackages.reduce((acc, p) => acc + Number(p.price ?? 0), 0);

  const noData = (studentsCount?.total ?? 0) === 0 && (teachersCount?.total ?? 0) === 0;

  return (
    <div>
      <PageHeader
        icon="🏠"
        title={`أهلاً ${user?.name ?? ""}`}
        subtitle={`لوحة اليوم — ${dateLabel(today)} · باقات ${monthLabel(month)}`}
        action={
          <Link href="/import" className="btn btn-primary">
            📥 استيراد الداتا
          </Link>
        }
      />

      {sp.demo === "1" ? (
        <div className="mb-6 rounded-2xl border border-ok/30 bg-ok-soft p-4 text-sm font-bold text-ok">
          ✅ النسخة التجريبية اتخزنت — كل الأسماء فيها وهمية بلاحقة «نموذجي».
        </div>
      ) : null}
      {sp.demo === "0" ? (
        <div className="mb-6 rounded-2xl border border-line bg-paper-2 p-4 text-sm font-bold text-ink-2">
          🧹 النسخة التجريبية اتشالت — الداتا الحقيقية ما اتلمستش.
        </div>
      ) : null}

      {noData ? (
        <Card title="المنصة فاضية لسه" hint="اختار واحدة من الاتنين — الاتنين آمنين ومش بيلمسوا داتا حقيقية.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-line bg-paper-2 p-4">
              <p className="font-display text-lg font-bold text-brand">📥 استيراد ملف الشيت</p>
              <p className="mt-1 text-sm text-ink-2">
                ارفع ملف المعلمين أو الطلاب (CSV) — هيتعرض لك جدول مراجعة بالتغييرات قبل ما تتكتب، ومفيش حاجة تتكتب من غير تأكيدك.
              </p>
              <Link href="/import" className="btn btn-primary mt-4 w-full">
                افتح الاستيراد
              </Link>
            </div>
            <div className="rounded-2xl border border-line bg-paper-2 p-4">
              <p className="font-display text-lg font-bold text-brand">🧪 نسخة تجريبية</p>
              <p className="mt-1 text-sm text-ink-2">
                بيانات وهمية بالكامل (أسماء بلاحقة «نموذجي») لتجربة الشاشات — وتتشال بضغطة في أي وقت.
              </p>
              <form action={seedDemoAction} className="mt-4">
                <button type="submit" className="btn btn-gold w-full">
                  أدخل نسخة تجريبية
                </button>
              </form>
            </div>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="حصص النهاردة" value={todaySessions.length} icon="📚" tone="gold" hint="زي ما هي في المنصة" />
            <StatCard
              label="حصص تمت وما اتحسبتش"
              value={unCounted?.total ?? 0}
              icon="⏳"
              tone={unCounted && unCounted.total > 0 ? "warn" : "ok"}
              hint="لا بخصم ولا أجر قبل المشاركة"
            />
            <StatCard
              label="متأخرين في الدفع"
              value={latePackages.length}
              icon="🚨"
              tone={latePackages.length > 0 ? "danger" : "ok"}
              hint={`من ${monthPackages.length} باقة`}
            />
            <StatCard
              label="حصص لم تُسجَّل"
              value={missed?.total ?? 0}
              icon="🕰️"
              tone={missed && missed.total > 0 ? "warn" : "ok"}
              hint="أيام فاتت وما اتسجلوش"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="الطلاب" value={studentsCount?.total ?? 0} icon="🧑‍🎓" hint={`${studentsCount?.active ?? 0} شغّال`} />
            <StatCard label="المعلمون" value={teachersCount?.total ?? 0} icon="🧑‍🏫" hint={`${teachersCount?.active ?? 0} شغّال`} />
            <StatCard label="باقات الشهر" value={monthPackages.length} icon="📦" tone="neutral" />
            <StatCard label="إجمالي أسعار الباقات" value={egp(monthRevenue, { compact: true })} icon="💰" tone="gold" hint="الأسعار المكتوبة بس" />
          </div>

          <Card
            title="حصص النهاردة"
            hint="الحصة ما بتتحسبش من الباقة ولا في أجر المعلم غير بعد «شارك على واتساب» — القاعدة دي هتشتغل في المرحلة 3."
          >
            {todaySessions.length === 0 ? (
              <EmptyState title="مفيش حصص مسجلة النهاردة" hint="الحصص بتتسجل من المنصة — لسه مرحلة 3 هتفتح شاشة المعلم." icon="📅" />
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>الميعاد</th>
                      <th>الطالب</th>
                      <th>المعلم</th>
                      <th>المدة</th>
                      <th>الحالة</th>
                      <th>محتسبة؟</th>
                    </tr>
                  </thead>
                  <tbody>
                    {todaySessions.map((s) => (
                      <tr key={s.id}>
                        <td className="num font-bold">{timeLabel(s.startTime)}</td>
                        <td>{s.studentName ?? "—"}</td>
                        <td>{s.teacherName ?? "—"}</td>
                        <td className="num">{s.minutes} د</td>
                        <td>
                          {s.status === "done" ? (
                            <Badge tone="ok">تمت</Badge>
                          ) : s.status === "excused_absent" ? (
                            <Badge tone="neutral">غياب بعذر</Badge>
                          ) : s.status === "absent" ? (
                            <Badge tone="danger">غياب بدون عذر</Badge>
                          ) : s.status === "postponed" ? (
                            <Badge tone="warn">مؤجّلة</Badge>
                          ) : (
                            <Badge tone="brand">مجدولة</Badge>
                          )}
                        </td>
                        <td>{s.countedAt ? <Badge tone="ok">أيه</Badge> : <Badge tone="warn">لأ</Badge>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {latePackages.length > 0 ? (
            <Card title="مين المفروض يدفع" hint="باقات الشهر الحالي اللي حالتها متأخر — من غير ما تدور في الجداول.">
              <ul className="divide-y divide-line">
                {latePackages.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                    <span className="font-bold">{p.studentName ?? "—"}</span>
                    <Badge tone="danger">متأخر · {p.sessionsCount} حصة</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}
