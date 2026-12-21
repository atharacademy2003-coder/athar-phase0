import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { sessions, students, teacherMonthlyRates, teachers } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { currentMonthEgypt, monthLabel } from "@/lib/format";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function TeachersPage() {
  const user = await getSessionUser();
  const month = currentMonthEgypt();

  const rows = await db
    .select({
      id: teachers.id,
      name: teachers.name,
      scope: teachers.scope,
      status: teachers.status,
      isDemo: teachers.isDemo,
      rate: teacherMonthlyRates.hourlyRate,
      studentsCount: sql<number>`(select count(*)::int from students s where s.teacher_id = ${teachers.id})`,
      sessionsCount: sql<number>`(select count(*)::int from sessions ss where ss.teacher_id = ${teachers.id} and ss.status in ('done'))`,
    })
    .from(teachers)
    .leftJoin(
      teacherMonthlyRates,
      sql`${teacherMonthlyRates.teacherId} = ${teachers.id} and ${teacherMonthlyRates.month} = ${month}`,
    )
    .orderBy(asc(teachers.name))
    .limit(300);

  const demoSessions = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(eq(sessions.isDemo, true))
    .limit(1);

  return (
    <div>
      <PageHeader
        icon="🧑‍🏫"
        title="المعلمون"
        subtitle={`أجر الساعة لشهر ${monthLabel(month)} — بيختلف من معلم لمعلم ومن شهر لشهر`}
      />

      {rows.length === 0 ? (
        <EmptyState title="مفيش معلمين" hint="استورد ملف المعلمين أو أدخل نسخة تجريبية من الإعدادات." icon="🧑‍🏫" />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>المعلم</th>
                  <th>أجر الساعة</th>
                  <th>عدد الطلاب</th>
                  <th>حصص تمت</th>
                  <th>نطاق التدريس</th>
                  <th>الحالة</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id}>
                    <td className="font-bold">
                      {t.name}
                      {t.isDemo ? <span className="badge ms-2 bg-gold-soft text-[#8a6d14]">تجريبي</span> : null}
                    </td>
                    <td className="num font-bold text-brand">
                      {t.rate ? Number(t.rate).toFixed(0) : <Badge tone="warn">مش متحدد</Badge>}
                    </td>
                    <td className="num">{t.studentsCount}</td>
                    <td className="num">{t.sessionsCount}</td>
                    <td className="text-sm">
                      {t.scope === "boys" ? "بنين" : t.scope === "girls" ? "بنات" : "الكل"}
                    </td>
                    <td>
                      {t.status === "active" ? (
                        <Badge tone="ok">شغّال</Badge>
                      ) : (
                        <Badge tone="warn">موقوف</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs text-ink-3">
            حسابات دخول المعلمين بتتعمل بدعوات في المرحلة 1 — دلوقتي بياناتهم وأجورهم مسجلة هنا بس.
            {user?.role === "manager" ? "" : ""}
          </p>
        </Card>
      )}

      {demoSessions.length > 0 ? (
        <p className="mt-4 text-xs text-ink-3">
          في داتا تجريبية موجودة — تقدر تشيلها من صفحة الإعدادات في أي وقت.
        </p>
      ) : null}
    </div>
  );
}
