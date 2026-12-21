import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { students, teacherMonthlyRates, teachers } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { currentMonthEgypt, monthLabel } from "@/lib/format";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { createTeacherLoginAction, updateTeacherAction } from "@/actions/people";

export const dynamic = "force-dynamic";

export default async function TeacherPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; err?: string; login?: string; pw?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "teachers");
  const teacherId = Number(id);
  const month = currentMonthEgypt();

  const t = (await db.select().from(teachers).where(eq(teachers.id, teacherId)).limit(1))[0];
  if (!t) notFound();

  const rates = await db.select().from(teacherMonthlyRates).where(eq(teacherMonthlyRates.teacherId, teacherId)).orderBy(asc(teacherMonthlyRates.month));
  const currentRate = rates.find((r) => r.month === month)?.hourlyRate ?? "0";

  const kids = await db
    .select({
      id: students.id,
      name: students.name,
      status: students.status,
      minutes: students.sessionMinutes,
      done: sql<number>`(select count(*)::int from sessions s where s.student_id = ${students.id} and s.counted_at is not null)`,
    })
    .from(students)
    .where(eq(students.teacherId, teacherId))
    .orderBy(asc(students.name));

  return (
    <div className="space-y-5">
      <Link href="/teachers" className="text-sm font-bold text-ink-2">← كل المعلمين</Link>
      <PageHeader icon="🧑‍🏫" title={t.name} subtitle={`${kids.length} طالب · أجر الساعة ${currentRate} ج.م`} action={<Badge tone={t.status === "active" ? "ok" : "warn"}>{t.status === "active" ? "شغّال" : "موقوف"}</Badge>} />

      {sp.saved ? <div className="rounded-2xl border border-ok/30 bg-ok-soft p-3 text-sm font-bold text-ok">✅ اتسجل</div> : null}
      {sp.err ? <div className="rounded-2xl border border-danger/30 bg-danger-soft p-3 text-sm font-bold text-danger">{decodeURIComponent(sp.err)}</div> : null}
      {sp.login ? (
        <div className="rounded-2xl border border-warn/30 bg-warn-soft p-4 text-sm">
          <p className="font-bold text-warn">حساب الدخول اتعمل — ابعت البيانات دي للمعلم دلوقتي، الباسورد مش هيظهر تاني:</p>
          <p className="mt-2 num font-bold">{decodeURIComponent(sp.login)}</p>
          <p className="num font-bold">{decodeURIComponent(sp.pw ?? "")}</p>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="طلاب شغّالين" value={kids.filter((k) => k.status === "active").length} icon="🧑‍🎓" />
        <StatCard label="حصص محسوبة" value={kids.reduce((a, k) => a + k.done, 0)} icon="✅" tone="ok" />
        <StatCard label="أجر الساعة" value={currentRate} icon="💵" tone="gold" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="بيانات المعلم">
          <form action={updateTeacherAction} className="grid grid-cols-2 gap-2">
            <input type="hidden" name="teacherId" value={teacherId} />
            <label className="col-span-2 text-xs font-bold text-ink-2">الاسم<input name="name" defaultValue={t.name} className="field mt-1 !min-h-10 !text-sm" /></label>
            <label className="col-span-2 text-xs font-bold text-ink-2">لينك زووم<input name="zoomUrl" defaultValue={t.zoomUrl ?? ""} className="field mt-1 !min-h-10 !text-sm" /></label>
            <label className="col-span-2 text-xs font-bold text-ink-2">لينك ميت<input name="meetUrl" defaultValue={t.meetUrl ?? ""} className="field mt-1 !min-h-10 !text-sm" /></label>
            <label className="text-xs font-bold text-ink-2">الشهر<input name="month" type="month" defaultValue={month} className="field mt-1 !min-h-10 !text-sm" /></label>
            <label className="text-xs font-bold text-ink-2">أجر الساعة<input name="rate" type="number" step="0.01" defaultValue={currentRate} className="field mt-1 !min-h-10 !text-sm" /></label>
            <label className="text-xs font-bold text-ink-2">الحالة
              <select name="status" defaultValue={t.status} className="field mt-1 !min-h-10 !text-sm">
                <option value="active">شغّال</option>
                <option value="suspended">موقوف</option>
              </select>
            </label>
            <button className="btn btn-primary col-span-2 !min-h-10 !text-sm">حفظ</button>
          </form>
        </Card>

        <div className="space-y-5">
          <Card title="حساب الدخول" hint="المعلم بيدخل يشوف حصصه ويسجلها ويبعت التقرير.">
            {t.userId ? <p className="text-sm font-bold text-ok">له حساب شغّال ✅</p> : (
              <form action={createTeacherLoginAction} className="grid gap-2">
                <input type="hidden" name="teacherId" value={teacherId} />
                <input type="hidden" name="name" value={t.name} />
                <label className="text-xs font-bold text-ink-2">الإيميل<input name="email" type="email" required className="field mt-1 !min-h-10 !text-sm" /></label>
                <button className="btn btn-gold !min-h-10 !text-sm">أنشئ حساب وباسورد</button>
              </form>
            )}
          </Card>

          <Card title="الأجور">
            {rates.length === 0 ? <EmptyState title="مفيش أجور مسجلة" icon="💵" /> : (
              <ul className="space-y-1 text-sm">
                {rates.map((r) => (
                  <li key={r.id} className="flex justify-between rounded-xl bg-paper-2 px-3 py-2">
                    <span>{monthLabel(r.month)}</span>
                    <span className="num font-bold">{r.hourlyRate} ج.م/ساعة</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Card title="طلاب المعلم">
        {kids.length === 0 ? <EmptyState title="مفيش طلاب" icon="🧑‍🎓" /> : (
          <div className="space-y-2">
            {kids.map((k) => (
              <Link key={k.id} href={`/students/${k.id}`} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm">
                <span className="font-bold text-brand">{k.name}</span>
                <span className="text-xs text-ink-3">{k.minutes} د · {k.done} حصة</span>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
