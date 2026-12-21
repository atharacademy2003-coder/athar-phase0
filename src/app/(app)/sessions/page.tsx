import Link from "next/link";
import { and, eq, gte, lte, sql, asc } from "drizzle-orm";
import { db } from "@/db";
import { sessions, students, teachers } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { currentMonthEgypt, dateLabel, monthLabel, timeLabel, todayEgypt, SESSION_STATUS_LABEL } from "@/lib/format";
import { generateMonthAction } from "@/actions/sessions";

export const dynamic = "force-dynamic";

export default async function SessionsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; date?: string; teacher?: string; status?: string; created?: string; noSchedule?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "sessions");

  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : currentMonthEgypt();
  const [y, m] = month.split("-").map(Number);
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
  const today = todayEgypt();

  const teacherList = await db.select({ id: teachers.id, name: teachers.name }).from(teachers).orderBy(asc(teachers.name));

  const where = [
    sp.date ? eq(sessions.date, sp.date) : and(gte(sessions.date, monthStart), lte(sessions.date, monthEnd)),
  ];
  if (sp.teacher) where.push(eq(sessions.teacherId, Number(sp.teacher)));
  if (sp.status) where.push(eq(sessions.status, sp.status));
  if (sp.q) where.push(sql`exists (select 1 from students st where st.id = ${sessions.studentId} and st.name like ${`%${sp.q}%`})`);

  const rows = await db
    .select({
      id: sessions.id,
      date: sessions.date,
      startTime: sessions.startTime,
      minutes: sessions.minutes,
      status: sessions.status,
      countedAt: sessions.countedAt,
      studentName: students.name,
      teacherName: teachers.name,
      hasReport: sql<boolean>`exists (select 1 from session_reports r where r.session_id = ${sessions.id})`,
      shared: sql<boolean>`exists (select 1 from session_reports r where r.session_id = ${sessions.id} and r.shared_at is not null)`,
    })
    .from(sessions)
    .leftJoin(students, eq(students.id, sessions.studentId))
    .leftJoin(teachers, eq(teachers.id, sessions.teacherId))
    .where(and(...where))
    .orderBy(sessions.date, sessions.startTime)
    .limit(400);

  const todayRows = rows.filter((r) => r.date === today);
  const pending = rows.filter((r) => r.date <= today && !r.countedAt && r.status !== "cancelled");

  return (
    <div className="space-y-6">
      <PageHeader
        icon="📅"
        title="الحصص"
        subtitle={`${monthLabel(month)} — ${rows.length} حصة`}
        action={
          user.role === "manager" ? (
            <form action={generateMonthAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="month" value={month} />
              <label className="text-xs font-bold text-ink-2">
                توليد حصص الشهر
                <select name="teacherId" className="field mt-1 !min-h-11 !text-sm" defaultValue="0">
                  <option value="0">كل المعلمين</option>
                  {teacherList.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </label>
              <button type="submit" className="btn btn-gold">📆 ولّد حصص {monthLabel(month)}</button>
            </form>
          ) : undefined
        }
      />

      {sp.created ? (
        <div className="rounded-2xl border border-ok/30 bg-ok-soft p-4 text-sm font-bold text-ok">
          ✅ اتولدت {sp.created} حصة. {Number(sp.noSchedule) > 0 ? `وفيه ${sp.noSchedule} طالب مالهمش مواعيد — مش هيتولد لهم حصص.` : ""}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="حصص النهاردة" value={todayRows.length} icon="📚" tone="gold" />
        <StatCard label="مستنية تسجيل أو مشاركة" value={pending.length} icon="⏳" tone={pending.length ? "warn" : "ok"} />
        <StatCard label="حصص الشهر" value={rows.length} icon="📅" />
      </div>

      <Card title="فلتر" hint="اختار الشهر أو يوم معين، أو معلم، أو حالة.">
        <form method="get" className="grid gap-3 sm:grid-cols-5">
          <label className="text-xs font-bold text-ink-2">
            اسم الطالب
            <input name="q" defaultValue={sp.q ?? ""} placeholder="ابحث بالاسم" className="field mt-1" />
          </label>
          <label className="text-xs font-bold text-ink-2">
            الشهر
            <input type="month" name="month" defaultValue={month} className="field mt-1" />
          </label>
          <label className="text-xs font-bold text-ink-2">
            يوم محدد
            <input type="date" name="date" defaultValue={sp.date ?? ""} className="field mt-1" />
          </label>
          <label className="text-xs font-bold text-ink-2">
            المعلم
            <select name="teacher" defaultValue={sp.teacher ?? ""} className="field mt-1">
              <option value="">كل المعلمين</option>
              {teacherList.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-bold text-ink-2">
            الحالة
            <select name="status" defaultValue={sp.status ?? ""} className="field mt-1">
              <option value="">كل الحالات</option>
              {Object.entries(SESSION_STATUS_LABEL).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
          <div className="sm:col-span-5">
            <button className="btn btn-primary" type="submit">اعرض</button>
          </div>
        </form>
      </Card>

      <Card title="قايمة الحصص">
        {rows.length === 0 ? (
          <EmptyState title="مفيش حصص في الفترة دي" hint="لو لسه مفيش مواعيد للطلاب، ضيف مواعيدهم الأول من صفحة الطالب، وبعدين ولّد حصص الشهر." icon="📅" />
        ) : (
          <div className="space-y-2">
            {rows.map((r) => (
              <Link
                key={r.id}
                href={`/sessions/${r.id}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 hover:bg-paper-2"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold text-brand">{r.studentName ?? "—"}</p>
                  <p className="mt-0.5 text-xs text-ink-3">
                    {dateLabel(r.date)} · <span className="num">{timeLabel(r.startTime)}</span> · {r.teacherName ?? "—"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {r.countedAt ? <Badge tone="ok">اتحسبت</Badge> : r.shared ? <Badge tone="warn">اتشاركت</Badge> : r.hasReport ? <Badge tone="warn">بدون مشاركة</Badge> : <Badge tone="neutral">مجدولة</Badge>}
                  <Badge tone={r.status === "done" ? "ok" : r.status === "absent" ? "danger" : r.status === "excused_absent" ? "neutral" : "brand"}>
                    {SESSION_STATUS_LABEL[r.status] ?? r.status}
                  </Badge>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
