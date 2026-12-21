import Link from "next/link";
import { and, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { sessionReports, sessions, students } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { teacherForUser } from "@/lib/queries";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { addDays, dateLabel, timeLabel, todayEgypt, SESSION_STATUS_LABEL } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MySessionsPage() {
  const user = await getSessionUser();
  if (!user) return null;

  const teacher = user.role === "teacher" ? await teacherForUser(user.id) : null;
  if (user.role === "manager") {
    return (
      <Card title="انت مدير">
        <p className="text-sm text-ink-2">شاشة «حصصي» للمعلمين. انت تفتح كل الحصص من صفحة الحصص.</p>
        <Link href="/sessions" className="btn btn-primary mt-4">افتح الحصص</Link>
      </Card>
    );
  }
  if (!teacher) {
    return (
      <Card title="حسابك مش مربوط بمعلم">
        <p className="text-sm text-ink-2">الإدارة لازم تربط حسابك باسمك في قايمة المعلمين عشان تشوف حصصك.</p>
      </Card>
    );
  }

  const today = todayEgypt();
  const from = addDays(today, -7);
  const to = addDays(today, 7);

  const rows = await db
    .select({
      id: sessions.id,
      date: sessions.date,
      startTime: sessions.startTime,
      minutes: sessions.minutes,
      status: sessions.status,
      countedAt: sessions.countedAt,
      studentName: students.name,
      hasReport: sessionReports.id,
      shared: sessionReports.sharedAt,
    })
    .from(sessions)
    .leftJoin(students, eq(students.id, sessions.studentId))
    .leftJoin(sessionReports, eq(sessionReports.sessionId, sessions.id))
    .where(and(eq(sessions.teacherId, teacher.id), gte(sessions.date, from), lte(sessions.date, to)))
    .orderBy(sessions.date, sessions.startTime);

  const todayRows = rows.filter((r) => r.date === today);
  const upcoming = rows.filter((r) => r.date > today);
  const past = rows.filter((r) => r.date < today && !r.countedAt && r.status !== "cancelled" && r.status !== "postponed");

  return (
    <div className="space-y-6">
      <PageHeader icon="📚" title={`حصصي — ${teacher.name}`} subtitle={dateLabel(today)} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="حصص النهاردة" value={todayRows.length} icon="📅" tone="gold" />
        <StatCard label="مستنية تسجيل" value={past.length} icon="⏳" tone={past.length ? "warn" : "ok"} />
        <StatCard label="اتحسبت الأسبوع ده" value={rows.filter((r) => r.countedAt).length} icon="✅" tone="ok" />
      </div>

      <Card title="النهاردة" hint="دوس على الحصة عشان تسجلها وتبعت التقرير.">
        {todayRows.length === 0 ? (
          <EmptyState title="مفيش حصص النهاردة" icon="🌿" />
        ) : (
          <div className="space-y-2">
            {todayRows.map((r) => (
              <Link key={r.id} href={`/sessions/${r.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 hover:bg-paper-2">
                <div>
                  <p className="font-bold text-brand">{r.studentName ?? "—"}</p>
                  <p className="text-xs text-ink-3"><span className="num">{timeLabel(r.startTime)}</span> · {r.minutes} د</p>
                </div>
                <div className="flex items-center gap-2">
                  {r.countedAt ? <Badge tone="ok">اتحسبت</Badge> : r.hasReport ? <Badge tone="warn">مستنية المشاركة</Badge> : <Badge tone="brand">سجّل</Badge>}
                  <span className="text-ink-3">‹</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>

      {past.length > 0 ? (
        <Card title="حصص فاتت ولسه ما اتسجلتش" hint="بتفضل مفتوحة لحد آخر اليوم اللي بعده، وبعدها بتتقفل وتحتاج الإدارة تفتحها.">
          <div className="space-y-2">
            {past.map((r) => (
              <Link key={r.id} href={`/sessions/${r.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-warn/30 bg-warn-soft/50 px-4 py-3">
                <div>
                  <p className="font-bold text-brand">{r.studentName ?? "—"}</p>
                  <p className="text-xs text-ink-3">{dateLabel(r.date)} · <span className="num">{timeLabel(r.startTime)}</span></p>
                </div>
                <Badge tone="warn">{SESSION_STATUS_LABEL[r.status] ?? r.status}</Badge>
              </Link>
            ))}
          </div>
        </Card>
      ) : null}

      <Card title="الجاي">
        {upcoming.length === 0 ? (
          <EmptyState title="مفيش حصص قدامك الأسبوع ده" icon="📭" />
        ) : (
          <div className="space-y-2">
            {upcoming.map((r) => (
              <Link key={r.id} href={`/sessions/${r.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3">
                <div>
                  <p className="font-bold text-brand">{r.studentName ?? "—"}</p>
                  <p className="text-xs text-ink-3">{dateLabel(r.date)} · <span className="num">{timeLabel(r.startTime)}</span></p>
                </div>
                <Badge tone="brand">مجدولة</Badge>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
