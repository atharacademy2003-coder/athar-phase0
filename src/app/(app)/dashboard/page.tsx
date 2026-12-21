import Link from "next/link";
import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { sessions, students, teachers } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { financeSnapshot } from "@/lib/queries";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { addDays, dateLabel, monthLabel, currentMonthEgypt, timeLabel, todayEgypt, SESSION_STATUS_LABEL } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) return null;
  const today = todayEgypt();
  const month = currentMonthEgypt();
  const monthStart = `${month}-01`;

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

  const [pending] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(sessions)
    .where(and(lte(sessions.date, today), isNull(sessions.countedAt), inArray(sessions.status, ["scheduled", "done"])));

  const [monthCounted] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(sessions)
    .where(and(gte(sessions.date, monthStart), lte(sessions.date, addDays(today, 31)), sql`${sessions.countedAt} is not null`));

  const finance = await financeSnapshot();
  const activeStudents = finance.filter((s) => s.status === "active");
  const due = activeStudents.filter((s) => s.dueNow);
  const dueTop = due.slice(0, 6);

  const [teachersWithWork] = await db
    .select({ total: sql<number>`count(distinct ${sessions.teacherId})::int` })
    .from(sessions)
    .where(and(gte(sessions.date, monthStart), sql`${sessions.countedAt} is not null`));

  const next = todaySessions.filter((s) => !s.countedAt && s.status !== "cancelled").slice(0, 8);
  const empty = activeStudents.length === 0 && todaySessions.length === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        icon="🏠"
        title={`أهلاً ${user.name.split(" ")[0]}`}
        subtitle={`${dateLabel(today)} · باقات ${monthLabel(month)}`}
        action={
          <Link href="/students" className="btn btn-primary">
            ➕ طالب جديد
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="حصص النهاردة" value={todaySessions.length} icon="📅" tone="gold" hint={`${todaySessions.filter((s) => s.countedAt).length} اتحسبت`} />
        <StatCard
          label="مستنية تسجيل أو مشاركة"
          value={pending?.total ?? 0}
          icon="⏳"
          tone={pending && pending.total > 0 ? "warn" : "ok"}
          hint="الحصة ما بتتحسبش غير بعد المشاركة"
        />
        <StatCard label="عليهم دفع دلوقتي" value={due.length} icon="🚨" tone={due.length ? "danger" : "ok"} hint={`من ${activeStudents.length} طالب شغّال`} />
        <StatCard label="حصص اتحسبت الشهر ده" value={monthCounted?.total ?? 0} icon="✅" tone="ok" hint={`${teachersWithWork?.total ?? 0} معلم`} />
      </div>

      {empty ? (
        <Card title="ابدأ من هنا">
          <div className="grid gap-4 sm:grid-cols-3">
            <Link href="/teachers" className="rounded-2xl border border-line bg-paper-2 p-4 hover:bg-paper-3">
              <p className="font-display text-lg font-bold text-brand">١. المعلمون</p>
              <p className="mt-1 text-sm text-ink-2">ضيف المعلمين وأجر الساعة ولينك الحصة.</p>
            </Link>
            <Link href="/students" className="rounded-2xl border border-line bg-paper-2 p-4 hover:bg-paper-3">
              <p className="font-display text-lg font-bold text-brand">٢. الطلاب</p>
              <p className="mt-1 text-sm text-ink-2">ضيف الطالب، باقته، ومواعيده الأسبوعية.</p>
            </Link>
            <Link href="/sessions" className="rounded-2xl border border-line bg-paper-2 p-4 hover:bg-paper-3">
              <p className="font-display text-lg font-bold text-brand">٣. الحصص</p>
              <p className="mt-1 text-sm text-ink-2">ولّد حصص الشهر من مواعيد الطلاب.</p>
            </Link>
          </div>
        </Card>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="حصص النهاردة" hint="اللي لسه محتاج تسجيل أو مشاركة.">
          {next.length === 0 ? (
            <EmptyState title="مفيش حصص مستنية النهاردة" icon="🌿" />
          ) : (
            <div className="space-y-2">
              {next.map((s) => (
                <Link key={s.id} href={`/sessions/${s.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3 hover:bg-paper-2">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-brand">{s.studentName ?? "—"}</p>
                    <p className="text-xs text-ink-3"><span className="num">{timeLabel(s.startTime)}</span> · {s.teacherName ?? "—"}</p>
                  </div>
                  <Badge tone={s.status === "done" ? "warn" : "brand"}>{SESSION_STATUS_LABEL[s.status] ?? s.status}</Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card title="مين يدفع دلوقتي" hint="الباقات اللي خلصت ولسه مش مدفوعة، أو باقة شهر فات مش مدفوعة.">
          {dueTop.length === 0 ? (
            <EmptyState title="مفيش حد عليه دفع" icon="✅" />
          ) : (
            <div className="space-y-2">
              {dueTop.map((s) => (
                <Link key={s.id} href={`/students/${s.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-danger/25 bg-danger-soft/40 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-brand">{s.name}</p>
                    <p className="text-xs text-ink-3">{s.teacherName} · {s.dueReason}</p>
                  </div>
                  <Badge tone="danger">{s.totalPrice - s.totalPaid > 0 ? `${Math.round(s.totalPrice - s.totalPaid)} ج.م` : "مستحق"}</Badge>
                </Link>
              ))}
              {due.length > dueTop.length ? (
                <Link href="/due" className="block pt-2 text-center text-sm font-bold text-brand">
                  شوف الكل ({due.length}) ←
                </Link>
              ) : null}
            </div>
          )}
        </Card>
      </div>

      <Card title="اختصارات">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { href: "/sessions", label: "الحصص", icon: "📅" },
            { href: "/students", label: "الطلاب", icon: "🧑‍🎓" },
            { href: "/teachers", label: "المعلمون", icon: "🧑‍🏫" },
            { href: "/log", label: "سجل الحركات", icon: "📜" },
          ].map((l) => (
            <Link key={l.href} href={l.href} className="flex items-center gap-2 rounded-2xl bg-paper-2 px-4 py-3 text-sm font-bold text-brand">
              <span aria-hidden>{l.icon}</span>
              {l.label}
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
