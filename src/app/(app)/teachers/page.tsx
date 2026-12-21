import Link from "next/link";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { teachers } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { currentMonthEgypt } from "@/lib/format";
import { currentRates } from "@/lib/queries";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { createTeacherAction } from "@/actions/people";

export const dynamic = "force-dynamic";

export default async function TeachersPage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "teachers");
  const month = currentMonthEgypt();

  const rows = await db
    .select({
      id: teachers.id,
      name: teachers.name,
      status: teachers.status,
      userId: teachers.userId,
      studentsCount: sql<number>`(select count(*)::int from students st where st.teacher_id = ${teachers.id} and st.status = 'active')`,
    })
    .from(teachers)
    .orderBy(asc(teachers.name));

  const rates = await currentRates(month);
  const active = rows.filter((r) => r.status === "active").length;

  return (
    <div className="space-y-6">
      <PageHeader icon="🧑‍🏫" title="المعلمون" subtitle={`${rows.length} معلم — ${active} شغّال`} />
      {sp.err ? <div className="rounded-2xl border border-danger/30 bg-danger-soft p-3 text-sm font-bold text-danger">{decodeURIComponent(sp.err)}</div> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="معلمون شغّالين" value={active} icon="✅" tone="ok" />
        <StatCard label="طلاب مرتبطين" value={rows.reduce((a, r) => a + r.studentsCount, 0)} icon="🧑‍🎓" />
        <StatCard label="معلمين بحساب دخول" value={rows.filter((r) => r.userId).length} icon="🔐" />
      </div>

      <Card title="القايمة">
        {rows.length === 0 ? <EmptyState title="مفيش معلمين" hint="ضيف معلم من الفورم تحت." icon="🧑‍🏫" /> : (
          <div className="space-y-2">
            {rows.map((t) => (
              <Link key={t.id} href={`/teachers/${t.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 hover:bg-paper-2">
                <div>
                  <p className="font-bold text-brand">{t.name}</p>
                  <p className="text-xs text-ink-3">{t.studentsCount} طالب · أجر الساعة {rates.get(t.id) ?? "—"} ج.م</p>
                </div>
                <div className="flex items-center gap-2">
                  {t.userId ? <Badge tone="ok">له حساب</Badge> : <Badge tone="neutral">بدون حساب</Badge>}
                  {t.status !== "active" ? <Badge tone="warn">موقوف</Badge> : null}
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>

      <Card title="إضافة معلم">
        <form action={createTeacherAction} className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-bold text-ink-2">الاسم<input name="name" required className="field mt-1" /></label>
          <label className="text-sm font-bold text-ink-2">أجر الساعة<input name="rate" type="number" step="0.01" defaultValue={70} className="field mt-1" /></label>
          <label className="text-sm font-bold text-ink-2">الشهر<input name="month" type="month" defaultValue={month} className="field mt-1" /></label>
          <label className="text-sm font-bold text-ink-2">لينك زووم<input name="zoomUrl" className="field mt-1" placeholder="https://zoom.us/j/..." /></label>
          <div className="sm:col-span-2"><button className="btn btn-primary w-full">➕ ضيف المعلم</button></div>
        </form>
      </Card>
    </div>
  );
}
