import Link from "next/link";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { sessionReports, sessions, students, teachers } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { currentMonthEgypt, dateLabel, monthLabel, timeLabel } from "@/lib/format";
import { ATTENDANCE_LABEL } from "@/lib/reports";

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; teacher?: string; q?: string; only?: string }>;
}) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "reports");

  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : currentMonthEgypt();
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const end = `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;

  const teacherRows = await db.select({ id: teachers.id, name: teachers.name }).from(teachers).orderBy(teachers.name);

  const where = [gte(sessions.date, start), lte(sessions.date, end)];
  if (sp.teacher) where.push(eq(sessions.teacherId, Number(sp.teacher)));
  if (sp.q) where.push(sql`exists (select 1 from students st where st.id = ${sessions.studentId} and st.name like ${`%${sp.q}%`})`);
  if (sp.only === "unshared") where.push(sql`${sessionReports.sharedAt} is null`);

  const rows = await db
    .select({
      id: sessions.id,
      date: sessions.date,
      startTime: sessions.startTime,
      status: sessions.status,
      countedAt: sessions.countedAt,
      attendance: sessionReports.attendance,
      sharedAt: sessionReports.sharedAt,
      studentName: students.name,
      teacherName: teachers.name,
    })
    .from(sessions)
    .innerJoin(sessionReports, eq(sessionReports.sessionId, sessions.id))
    .leftJoin(students, eq(students.id, sessions.studentId))
    .leftJoin(teachers, eq(teachers.id, sessions.teacherId))
    .where(and(...where))
    .orderBy(desc(sessions.date), desc(sessions.startTime))
    .limit(300);

  const unshared = rows.filter((r) => !r.sharedAt);

  return (
    <div className="space-y-5">
      <PageHeader icon="📝" title="التقارير" subtitle={`${monthLabel(month)} — ${rows.length} تقرير`} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="تقارير الشهر" value={rows.length} icon="📝" />
        <StatCard label="اتشاركت" value={rows.filter((r) => r.sharedAt).length} icon="✓" tone="ok" />
        <StatCard label="اتحفظت ولسه ما اتبعتتش" value={unshared.length} icon="⏳" tone={unshared.length ? "warn" : "ok"} />
      </div>

      <Card title="فلتر">
        <form method="get" className="grid gap-3 sm:grid-cols-4">
          <label className="text-xs font-bold text-ink-2">اسم الطالب
            <input name="q" defaultValue={sp.q ?? ""} placeholder="ابحث بالاسم" className="field mt-1" />
          </label>
          <label className="text-xs font-bold text-ink-2">الشهر
            <input type="month" name="month" defaultValue={month} className="field mt-1" />
          </label>
          <label className="text-xs font-bold text-ink-2">المعلم
            <select name="teacher" defaultValue={sp.teacher ?? ""} className="field mt-1">
              <option value="">كل المعلمين</option>
              {teacherRows.map((t) => (<option key={t.id} value={t.id}>{t.name}</option>))}
            </select>
          </label>
          <label className="text-xs font-bold text-ink-2">الحالة
            <select name="only" defaultValue={sp.only ?? ""} className="field mt-1">
              <option value="">الكل</option>
              <option value="unshared">اللي ما اتبعتش</option>
            </select>
          </label>
          <div className="sm:col-span-4"><button className="btn btn-primary">اعرض</button></div>
        </form>
      </Card>

      <Card title="قايمة التقارير">
        {rows.length === 0 ? (
          <EmptyState title="مفيش تقارير في الفترة دي" hint="التقارير بتظهر هنا أول ما المعلم يسجل حصة." icon="📝" />
        ) : (
          <div className="space-y-2">
            {rows.map((r) => (
              <Link key={r.id} href={`/sessions/${r.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 hover:bg-paper-2">
                <div className="min-w-0">
                  <p className="truncate font-bold text-brand">{r.studentName ?? "—"}</p>
                  <p className="text-xs text-ink-3">{dateLabel(r.date)} · <span className="num">{timeLabel(r.startTime)}</span> · {r.teacherName ?? "—"}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1">
                  <Badge tone={r.attendance === "present" ? "ok" : r.attendance === "absent" ? "danger" : "neutral"}>
                    {ATTENDANCE_LABEL[r.attendance] ?? r.attendance}
                  </Badge>
                  {r.sharedAt ? <Badge tone="ok">اتبعت</Badge> : <Badge tone="warn">لسه</Badge>}
                  {r.countedAt ? <Badge tone="brand">محتسبة</Badge> : null}
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
