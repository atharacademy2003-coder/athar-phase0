import Link from "next/link";
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { sessionReports, sessions, students, teachers } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { financeSnapshot } from "@/lib/queries";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { addDays, dateLabel, timeLabel, todayEgypt } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ExceptionsPage() {
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "exceptions");
  const today = todayEgypt();
  const since = addDays(today, -60);

  const noReport = await db
    .select({ id: sessions.id, date: sessions.date, startTime: sessions.startTime, studentName: students.name, teacherName: teachers.name })
    .from(sessions)
    .leftJoin(sessionReports, eq(sessionReports.sessionId, sessions.id))
    .leftJoin(students, eq(students.id, sessions.studentId))
    .leftJoin(teachers, eq(teachers.id, sessions.teacherId))
    .where(and(lt(sessions.date, today), isNull(sessionReports.id), sql`${sessions.status} in ('scheduled','done')`, sql`${sessions.date} >= ${since}`))
    .orderBy(sessions.date)
    .limit(50);

  const unshared = await db
    .select({ id: sessions.id, date: sessions.date, studentName: students.name, teacherName: teachers.name })
    .from(sessions)
    .innerJoin(sessionReports, eq(sessionReports.sessionId, sessions.id))
    .leftJoin(students, eq(students.id, sessions.studentId))
    .leftJoin(teachers, eq(teachers.id, sessions.teacherId))
    .where(and(isNull(sessionReports.sharedAt), sql`${sessions.date} >= ${since}`))
    .orderBy(sessions.date)
    .limit(50);

  const noSchedule = await db
    .select({ id: students.id, name: students.name, teacherName: teachers.name })
    .from(students)
    .leftJoin(teachers, eq(teachers.id, students.teacherId))
    .where(and(eq(students.status, "active"), sql`not exists (select 1 from student_schedules sc where sc.student_id = ${students.id} and sc.end_date is null)`))
    .orderBy(students.name)
    .limit(50);

  const noLogin = await db
    .select({ id: teachers.id, name: teachers.name })
    .from(teachers)
    .where(and(eq(teachers.status, "active"), isNull(teachers.userId)))
    .orderBy(teachers.name)
    .limit(50);

  const finance = await financeSnapshot();
  const mismatch = finance
    .flatMap((s) => s.packages.filter((p) => (p.price > 0 && p.netPaid > p.price + 0.001) || (p.price === 0 && p.netPaid > 0)).map((p) => ({ student: s, pkg: p })))
    .slice(0, 50);

  const total = noReport.length + unshared.length + noSchedule.length + noLogin.length + mismatch.length;

  return (
    <div className="space-y-5">
      <PageHeader icon="⚠️" title="الاستثناءات" subtitle="الحاجات اللي محتاجة نظرة منك — بدل ما تدور عليها واحدة واحدة." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="حصص من غير تقرير" value={noReport.length} tone={noReport.length ? "danger" : "ok"} />
        <StatCard label="تقارير ما اتبعتتش" value={unshared.length} tone={unshared.length ? "warn" : "ok"} />
        <StatCard label="طلاب من غير مواعيد" value={noSchedule.length} tone={noSchedule.length ? "warn" : "ok"} />
        <StatCard label="معلمين من غير دخول" value={noLogin.length} tone={noLogin.length ? "warn" : "ok"} />
        <StatCard label="دفعات مش مطابقة" value={mismatch.length} tone={mismatch.length ? "warn" : "ok"} />
      </div>

      {total === 0 ? <EmptyState title="مفيش استثناءات" hint="كل حاجة ماشية زي ما هي." icon="✓" /> : null}

      <Card title="حصص فاتت من غير تقرير" hint="آخر ٦٠ يوم.">
        {noReport.length === 0 ? <p className="text-sm text-ink-3">مفيش.</p> : (
          <div className="space-y-1">
            {noReport.map((r) => (
              <Link key={r.id} href={`/sessions/${r.id}`} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm">
                <span className="font-bold text-brand">{r.studentName ?? "—"}</span>
                <span className="text-xs text-ink-3">{dateLabel(r.date)} · <span className="num">{timeLabel(r.startTime)}</span> · {r.teacherName ?? "—"}</span>
              </Link>
            ))}
          </div>
        )}
      </Card>

      <Card title="تقارير اتحفظت ولسه ما اتبعتتش" hint="الحصة ما بتتحسبش غير بعد المشاركة.">
        {unshared.length === 0 ? <p className="text-sm text-ink-3">مفيش.</p> : (
          <div className="space-y-1">
            {unshared.map((r) => (
              <Link key={r.id} href={`/sessions/${r.id}`} className="flex items-center justify-between gap-2 rounded-xl border border-warn/30 bg-warn-soft/40 px-3 py-2 text-sm">
                <span className="font-bold text-brand">{r.studentName ?? "—"}</span>
                <span className="text-xs text-ink-3">{dateLabel(r.date)} · {r.teacherName ?? "—"}</span>
              </Link>
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="طلاب شغّالين من غير مواعيد" hint="مش هيتولد لهم حصص.">
          {noSchedule.length === 0 ? <p className="text-sm text-ink-3">مفيش.</p> : (
            <ul className="space-y-1 text-sm">
              {noSchedule.map((s) => (
                <li key={s.id} className="flex justify-between rounded-xl border border-line px-3 py-2">
                  <Link href={`/students/${s.id}`} className="font-bold text-brand">{s.name}</Link>
                  <span className="text-xs text-ink-3">{s.teacherName ?? "بدون معلم"}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="معلمين من غير حساب دخول">
          {noLogin.length === 0 ? <p className="text-sm text-ink-3">مفيش.</p> : (
            <ul className="space-y-1 text-sm">
              {noLogin.map((t) => (
                <li key={t.id} className="flex justify-between rounded-xl border border-line px-3 py-2">
                  <Link href={`/teachers/${t.id}`} className="font-bold text-brand">{t.name}</Link>
                  <Badge tone="warn">من غير حساب</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="دفعات مش مطابقة" hint="دفع أكتر من سعر الباقة، أو باقة من غير سعر وفيها دفعة.">
        {mismatch.length === 0 ? <p className="text-sm text-ink-3">مفيش.</p> : (
          <ul className="space-y-1 text-sm">
            {mismatch.map((m) => (
              <li key={m.pkg.id} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2">
                <Link href={`/students/${m.student.id}`} className="font-bold text-brand">{m.student.name}</Link>
                <span className="num text-xs text-ink-3">{m.pkg.month} · دفع {m.pkg.netPaid} · السعر {m.pkg.price}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
