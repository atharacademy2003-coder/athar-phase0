import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  packageCounters,
  packagePayments,
  packages,
  parents,
  sessions,
  studentSchedules,
  students,
  teachers,
} from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { allocate, paidState, type Stage } from "@/lib/academics";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { addDays, currentMonthEgypt, dateLabel, monthLabel, toNum, todayEgypt, WEEKDAYS_AR, PAYMENT_METHOD_LABEL, STUDENT_STATUS_LABEL } from "@/lib/format";
import { addScheduleAction, savePackageAction, updateStudentAction } from "@/actions/people";
import { addPaymentAction, reversePaymentAction } from "@/actions/finance";

export const dynamic = "force-dynamic";

const STAGE_LABEL: Record<string, string> = { begun: "بدأ", verge: "على وشك الانتهاء", ended: "انتهت", none: "بدون باقة" };
const STAGE_TONE: Record<string, "ok" | "warn" | "danger" | "neutral"> = { begun: "ok", verge: "warn", ended: "danger", none: "neutral" };

export default async function StudentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; paid?: string; reversed?: string; err?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "students");

  const studentId = Number(id);
  const row = (
    await db
      .select({ s: students, teacherName: teachers.name, parentName: parents.name, parentPhone: parents.phone })
      .from(students)
      .leftJoin(teachers, eq(teachers.id, students.teacherId))
      .leftJoin(parents, eq(parents.id, students.parentId))
      .where(eq(students.id, studentId))
      .limit(1)
  )[0];
  if (!row) notFound();

  const teacherList = await db.select({ id: teachers.id, name: teachers.name }).from(teachers).orderBy(asc(teachers.name));

  const pkgRows = await db.select().from(packages).where(eq(packages.studentId, studentId)).orderBy(asc(packages.month));
  const counters = await db.select().from(packageCounters);
  const carried = new Map(counters.map((c) => [c.packageId, c.carriedIn]));
  const payments = await db.select().from(packagePayments).where(eq(packagePayments.studentId, studentId)).orderBy(desc(packagePayments.paidAt));

  const counted = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(and(eq(sessions.studentId, studentId)))
    .orderBy(asc(sessions.date));
  const countedRows = counted.length;

  const netByPkg = new Map<number, number>();
  for (const p of payments) netByPkg.set(p.packageId, (netByPkg.get(p.packageId) ?? 0) + toNum(p.amount));

  const base = pkgRows.map((p) => ({
    id: p.id,
    month: p.month,
    sessionsCount: p.sessionsCount,
    carriedIn: carried.get(p.id) ?? 0,
    price: toNum(p.price),
    netPaid: netByPkg.get(p.id) ?? 0,
  }));
  const alloc = allocate(base, countedRows);
  const withAlloc = base.map((p) => {
    const a = alloc.get(p.id) ?? { capacity: 0, consumed: 0, remaining: 0, stage: "none" as Stage };
    return { ...p, ...a, paid: paidState(p.price, p.netPaid) };
  });
  const current = withAlloc[withAlloc.length - 1];

  const schedules = await db
    .select()
    .from(studentSchedules)
    .where(and(eq(studentSchedules.studentId, studentId), isNull(studentSchedules.endDate)));

  const lastSession = (
    await db.select({ date: sessions.date }).from(sessions).where(eq(sessions.studentId, studentId)).orderBy(desc(sessions.date)).limit(1)
  )[0];

  const daysLate = current && current.paid !== "paid" && row.s.paymentMode === "postpaid" && current.stage === "ended" ? 3 : 0;

  return (
    <div className="space-y-5">
      <Link href="/students" className="text-sm font-bold text-ink-2">← كل الطلاب</Link>
      <PageHeader
        icon="🧑‍🎓"
        title={row.s.name}
        subtitle={`${row.teacherName ?? "بدون معلم"} · ${row.s.sessionMinutes} دقيقة · ${STUDENT_STATUS_LABEL[row.s.status] ?? row.s.status} · ${row.s.paymentMode === "prepaid" ? "مقدم" : "مؤخر"}`}
        action={<Badge tone="neutral">{row.parentName ?? "بدون ولي أمر"}{row.parentPhone ? ` · ${row.parentPhone}` : ""}</Badge>}
      />

      {sp.saved ? <div className="rounded-2xl border border-ok/30 bg-ok-soft p-3 text-sm font-bold text-ok">✅ اتسجل</div> : null}
      {sp.err ? <div className="rounded-2xl border border-danger/30 bg-danger-soft p-3 text-sm font-bold text-danger">{decodeURIComponent(sp.err)}</div> : null}

      {current ? (
        <div className="grid gap-4 sm:grid-cols-4">
          <StatCard label="باقي من الباقة" value={current.remaining} icon="📦" tone={current.remaining === 0 ? "danger" : current.remaining <= 1 ? "warn" : "ok"} hint={`${monthLabel(current.month)} · ${current.capacity} حصة`} />
          <StatCard label="حالة الباقة" value={STAGE_LABEL[current.stage]} icon="📊" tone={STAGE_TONE[current.stage]} hint={`اتاخد ${current.consumed} من ${current.capacity}`} />
          <StatCard label="الدفع" value={current.paid === "paid" ? "مدفوعة" : current.paid === "partial" ? "دفع جزئي" : "مش مدفوعة"} icon="💰" tone={current.paid === "paid" ? "ok" : "danger"} hint={`${current.netPaid} من ${current.price} ج.م`} />
          <StatCard label="آخر حصة" value={lastSession ? dateLabel(lastSession.date) : "—"} icon="📅" tone="neutral" />
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="الباقات" hint="الحصص بتتاخد من أقدم باقة الأول، والمرحّل بيتاكل قبل الجديد.">
          {withAlloc.length === 0 ? (
            <EmptyState title="مفيش باقات" hint="ضيف باقة من الفورم تحت." icon="📦" />
          ) : (
            <div className="space-y-3">
              {withAlloc.map((p) => (
                <div key={p.id} className="rounded-2xl border border-line p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="font-bold text-brand">{monthLabel(p.month)}</span>
                    <div className="flex gap-1">
                      <Badge tone={STAGE_TONE[p.stage]}>{STAGE_LABEL[p.stage]}</Badge>
                      <Badge tone={p.paid === "paid" ? "ok" : p.paid === "partial" ? "warn" : "danger"}>{p.paid === "paid" ? "مدفوعة" : p.paid === "partial" ? "جزئي" : "غير مدفوعة"}</Badge>
                    </div>
                  </div>
                  <form action={savePackageAction} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <input type="hidden" name="studentId" value={studentId} />
                    <input type="hidden" name="packageId" value={p.id} />
                    <input type="hidden" name="month" value={p.month} />
                    <label className="text-xs font-bold text-ink-2">حصص الشهر<input name="sessionsCount" type="number" defaultValue={p.sessionsCount} className="field mt-1 !min-h-10 !text-sm" /></label>
                    <label className="text-xs font-bold text-ink-2">المرحّل<input name="carriedIn" type="number" defaultValue={p.carriedIn} className="field mt-1 !min-h-10 !text-sm" /></label>
                    <label className="text-xs font-bold text-ink-2">السعر<input name="price" type="number" step="0.01" defaultValue={p.price} className="field mt-1 !min-h-10 !text-sm" /></label>
                    <button className="btn btn-ghost mt-5 !min-h-10 !text-sm">حفظ</button>
                  </form>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-3">
                    <span>اتاخد {p.consumed} · باقي {p.remaining}</span>
                    {p.paid !== "paid" && p.price > 0 ? (
                      <form action={addPaymentAction} className="flex flex-wrap items-end gap-1">
                        <input type="hidden" name="packageId" value={p.id} />
                        <input type="hidden" name="back" value={`/students/${studentId}`} />
                        <input name="amount" type="number" step="0.01" placeholder="المبلغ" className="field !min-h-9 !w-24 !text-xs" />
                        <select name="method" className="field !min-h-9 !text-xs">
                          {Object.entries(PAYMENT_METHOD_LABEL).map(([k, v]) => (<option key={k} value={k}>{v}</option>))}
                        </select>
                        <button className="btn btn-gold !min-h-9 !px-2 !text-xs">سجّل دفع</button>
                      </form>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}

          <form action={savePackageAction} className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-paper-2 p-3 sm:grid-cols-4">
            <input type="hidden" name="studentId" value={studentId} />
            <label className="text-xs font-bold text-ink-2">شهر جديد<input name="month" type="month" defaultValue={currentMonthEgypt()} className="field mt-1 !min-h-10 !text-sm" /></label>
            <label className="text-xs font-bold text-ink-2">عدد الحصص<input name="sessionsCount" type="number" defaultValue={8} className="field mt-1 !min-h-10 !text-sm" /></label>
            <label className="text-xs font-bold text-ink-2">السعر<input name="price" type="number" step="0.01" defaultValue={0} className="field mt-1 !min-h-10 !text-sm" /></label>
            <button className="btn btn-primary mt-5 !min-h-10 !text-sm">➕ باقة</button>
          </form>
        </Card>

        <div className="space-y-5">
          <Card title="المواعيد" hint="المواعيد دي اللي بتتولد منها الحصص كل شهر.">
            {schedules.length === 0 ? <EmptyState title="مفيش مواعيد" icon="📅" /> : (
              <ul className="mb-3 space-y-1 text-sm">
                {schedules.map((s) => (
                  <li key={s.id} className="flex justify-between rounded-xl bg-paper-2 px-3 py-2">
                    <span className="font-bold">{WEEKDAYS_AR[s.weekday]}</span>
                    <span className="num">{s.startTime} · {s.minutes} د</span>
                  </li>
                ))}
              </ul>
            )}
            <form action={addScheduleAction} className="space-y-2">
              <input type="hidden" name="studentId" value={studentId} />
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS_AR.map((w, i) => (
                  <label key={w} className="flex items-center gap-1 rounded-xl border border-line px-2 py-1 text-xs font-bold">
                    <input type="checkbox" name="weekday" value={i} />
                    {w}
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="text-xs font-bold text-ink-2">الوقت<input name="startTime" type="time" defaultValue="17:00" className="field mt-1 !min-h-10 !text-sm" /></label>
                <label className="text-xs font-bold text-ink-2">المدة<input name="minutes" type="number" defaultValue={row.s.sessionMinutes} className="field mt-1 !min-h-10 !text-sm" /></label>
                <label className="text-xs font-bold text-ink-2">من تاريخ<input name="startDate" type="date" defaultValue={todayEgypt()} className="field mt-1 !min-h-10 !text-sm" /></label>
              </div>
              <button className="btn btn-ghost w-full !min-h-10 !text-sm">حفظ المواعيد</button>
            </form>
          </Card>

          <Card title="بيانات الطالب">
            <form action={updateStudentAction} className="grid grid-cols-2 gap-2">
              <input type="hidden" name="studentId" value={studentId} />
              <label className="col-span-2 text-xs font-bold text-ink-2">الاسم<input name="name" defaultValue={row.s.name} className="field mt-1 !min-h-10 !text-sm" /></label>
              <label className="text-xs font-bold text-ink-2">المعلم
                <select name="teacherId" defaultValue={row.s.teacherId ?? ""} className="field mt-1 !min-h-10 !text-sm">
                  <option value="">بدون</option>
                  {teacherList.map((t) => (<option key={t.id} value={t.id}>{t.name}</option>))}
                </select>
              </label>
              <label className="text-xs font-bold text-ink-2">المدة<input name="minutes" type="number" defaultValue={row.s.sessionMinutes} className="field mt-1 !min-h-10 !text-sm" /></label>
              <label className="text-xs font-bold text-ink-2">الدفع
                <select name="paymentMode" defaultValue={row.s.paymentMode} className="field mt-1 !min-h-10 !text-sm">
                  <option value="prepaid">مقدم</option>
                  <option value="postpaid">مؤخر</option>
                </select>
              </label>
              <label className="text-xs font-bold text-ink-2">الحالة
                <select name="status" defaultValue={row.s.status} className="field mt-1 !min-h-10 !text-sm">
                  {Object.entries(STUDENT_STATUS_LABEL).map(([k, v]) => (<option key={k} value={k}>{v}</option>))}
                </select>
              </label>
              <label className="col-span-2 text-xs font-bold text-ink-2">ملاحظات<input name="notes" defaultValue={row.s.notes ?? ""} className="field mt-1 !min-h-10 !text-sm" /></label>
              <button className="btn btn-primary col-span-2 !min-h-10 !text-sm">حفظ البيانات</button>
            </form>
          </Card>

          <Card title="المدفوعات">
            {payments.length === 0 ? <EmptyState title="مفيش مدفوعات" icon="💰" /> : (
              <ul className="space-y-1 text-sm">
                {payments.map((p) => (
                  <li key={p.id} className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 ${p.isReversal ? "bg-danger-soft" : "bg-paper-2"}`}>
                    <span className="num font-bold">{toNum(p.amount)} ج.م</span>
                    <span className="text-xs text-ink-3">{p.paidAt} · {PAYMENT_METHOD_LABEL[p.method] ?? p.method}</span>
                    {!p.isReversal ? (
                      <form action={reversePaymentAction}>
                        <input type="hidden" name="paymentId" value={p.id} />
                        <input type="hidden" name="back" value={`/students/${studentId}`} />
                        <button className="text-xs font-bold text-danger">عكس</button>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
