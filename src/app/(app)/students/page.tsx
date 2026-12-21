import Link from "next/link";
import { and, asc, eq, ilike, sql } from "drizzle-orm";
import { db } from "@/db";
import { packageCounters, packages, students, teachers } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { currentMonthEgypt, egp, monthLabel } from "@/lib/format";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const user = await getSessionUser();
  const sp = await searchParams;
  const month = currentMonthEgypt();
  const q = (sp.q ?? "").trim();
  const status = sp.status ?? "";

  // المعلم يشوف طلابه بس — الفلترة على مستوى الاستعلام نفسه
  const teacherOfUser =
    user && user.role === "teacher"
      ? (await db.select().from(teachers).where(eq(teachers.userId, user.id)).limit(1))[0]
      : null;

  const conditions = [];
  if (teacherOfUser) conditions.push(eq(students.teacherId, teacherOfUser.id));
  if (q) conditions.push(ilike(students.name, `%${q}%`));
  if (status) conditions.push(eq(students.status, status));

  const rows = await db
    .select({
      id: students.id,
      name: students.name,
      scheduleText: students.scheduleText,
      minutes: students.sessionMinutes,
      rate: students.hourlyRate,
      status: students.status,
      teacherName: teachers.name,
      isDemo: students.isDemo,
      monthly: packages.sessionsCount,
      price: packages.price,
      paymentStatus: packages.paymentStatus,
      carried: packageCounters.carriedIn,
      consumed: packageCounters.consumed,
    })
    .from(students)
    .leftJoin(teachers, eq(teachers.id, students.teacherId))
    .leftJoin(packages, and(eq(packages.studentId, students.id), eq(packages.month, month)))
    .leftJoin(packageCounters, eq(packageCounters.packageId, packages.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(asc(students.name))
    .limit(400);

  const [statusCounts] = await db
    .select({
      active: sql<number>`count(*) filter (where status = 'active')::int`,
      suspended: sql<number>`count(*) filter (where status = 'suspended')::int`,
      disabled: sql<number>`count(*) filter (where status = 'disabled')::int`,
      total: sql<number>`count(*)::int`,
    })
    .from(students);

  const remaining = (r: (typeof rows)[number]) => {
    if (r.monthly === null) return null;
    return (r.carried ?? 0) + (r.monthly ?? 0) - (r.consumed ?? 0);
  };

  return (
    <div>
      <PageHeader
        icon="🧑‍🎓"
        title="الطلاب"
        subtitle={`باقات ${monthLabel(month)} — الحصص المتبقية محسوبة من المرحّل + حصص الشهر − المستهلك`}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="الطلاب" value={statusCounts?.total ?? 0} icon="🧑‍🎓" />
        <StatCard label="شغّال" value={statusCounts?.active ?? 0} icon="✅" tone="ok" />
        <StatCard label="موقوف" value={statusCounts?.suspended ?? 0} icon="⏸️" tone="warn" />
        <StatCard label="معطّل" value={statusCounts?.disabled ?? 0} icon="🚫" tone="neutral" />
      </div>

      <Card className="mb-6">
        <form className="flex flex-wrap items-end gap-3" action="/students">
          <label className="block grow">
            <span className="mb-1 block text-sm font-bold text-ink-2">بحث بالاسم</span>
            <input name="q" defaultValue={q} className="field" placeholder="اكتب اسم الطالب" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-ink-2">الحالة</span>
            <select name="status" defaultValue={status} className="field">
              <option value="">الكل</option>
              <option value="active">شغّال</option>
              <option value="suspended">موقوف</option>
              <option value="disabled">معطّل</option>
            </select>
          </label>
          <button type="submit" className="btn btn-primary">
            🔍 بحث
          </button>
        </form>
      </Card>

      {rows.length === 0 ? (
        <EmptyState
          title="مفيش طلاب"
          hint="استورد ملف الشيت من صفحة الاستيراد، أو أدخل نسخة تجريبية من الإعدادات."
          icon="🧑‍🎓"
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>الطالب</th>
                  <th>المعلم</th>
                  <th>الميعاد (زي الشيت)</th>
                  <th>المدة</th>
                  <th>أجر الساعة</th>
                  <th>المرحّل</th>
                  <th>حصص الشهر</th>
                  <th>المتبقي</th>
                  <th>سعر الباقة</th>
                  <th>الحالة</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const rem = remaining(r);
                  return (
                    <tr key={r.id}>
                      <td className="font-bold">
                        {r.name}
                        {r.isDemo ? <span className="badge ms-2 bg-gold-soft text-[#8a6d14]">تجريبي</span> : null}
                      </td>
                      <td>{r.teacherName ?? "—"}</td>
                      <td className="text-sm">{r.scheduleText ?? "—"}</td>
                      <td className="num">{r.minutes} د</td>
                      <td className="num">{Number(r.rate).toFixed(0)}</td>
                      <td className="num">{r.carried ?? "—"}</td>
                      <td className="num">{r.monthly ?? "—"}</td>
                      <td>
                        {rem === null ? (
                          <Badge tone="neutral">مفيش باقة</Badge>
                        ) : (
                          <span className="num font-bold text-brand">{rem}</span>
                        )}
                      </td>
                      <td>
                        {r.price && Number(r.price) > 0 ? (
                          egp(r.price, { compact: true })
                        ) : (
                          <Badge tone="warn">السعر فاضي</Badge>
                        )}
                      </td>
                      <td>
                        {r.status === "active" ? (
                          <Badge tone="ok">شغّال</Badge>
                        ) : r.status === "suspended" ? (
                          <Badge tone="warn">موقوف</Badge>
                        ) : (
                          <Badge tone="neutral">معطّل</Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs text-ink-3">
            بيانات {rows.length} طالب — صفحة واحدة لحد 400، والباقي بالبحث. الأسعار الفاضية هتتعبى من الإدارة في المرحلة 2.
          </p>
        </Card>
      )}

      <p className="mt-6 text-xs text-ink-3">
        <Link href="/import" className="underline">
          استيراد ملف الشيت
        </Link>{" "}
        — بيتعمل بجدول مراجعة وتأكيد قبل أي كتابة.
      </p>
    </div>
  );
}
