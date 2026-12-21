import Link from "next/link";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { teachers } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { financeSnapshot } from "@/lib/queries";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { currentMonthEgypt, STUDENT_STATUS_LABEL } from "@/lib/format";
import { createStudentAction } from "@/actions/people";

export const dynamic = "force-dynamic";

const STAGE_TONE: Record<string, "ok" | "warn" | "danger" | "neutral"> = {
  begun: "ok",
  verge: "warn",
  ended: "danger",
  none: "neutral",
};
const STAGE_LABEL: Record<string, string> = {
  begun: "بدأ",
  verge: "على وشك الانتهاء",
  ended: "انتهت",
  none: "بدون باقة",
};

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; teacher?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "students");

  const teacherList = await db.select({ id: teachers.id, name: teachers.name }).from(teachers).orderBy(asc(teachers.name));
  const all = await financeSnapshot();

  const q = (sp.q ?? "").trim();
  const rows = all.filter((s) => {
    if (q && !s.name.includes(q)) return false;
    if (sp.status && s.status !== sp.status) return false;
    if (sp.teacher && String(s.teacherId) !== sp.teacher) return false;
    return true;
  });

  const active = all.filter((s) => s.status === "active").length;
  const dueCount = all.filter((s) => s.dueNow && s.status === "active").length;

  return (
    <div className="space-y-6">
      <PageHeader icon="🧑‍🎓" title="الطلاب" subtitle={`${all.length} طالب — ${active} شغّال`} />

      {sp.err ? <div className="rounded-2xl border border-danger/30 bg-danger-soft p-4 text-sm font-bold text-danger">{decodeURIComponent(sp.err)}</div> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="شغّال" value={active} icon="✅" tone="ok" />
        <StatCard label="مستحق عليه دفع" value={dueCount} icon="🚨" tone={dueCount ? "danger" : "ok"} />
        <StatCard label="موقوف / معطّل" value={all.length - active} icon="⏸️" />
      </div>

      <Card title="بحث" hint="بالاسم، أو بالمعلم، أو بالحالة.">
        <form method="get" className="grid gap-3 sm:grid-cols-4">
          <input name="q" defaultValue={q} placeholder="اسم الطالب" className="field sm:col-span-2" />
          <select name="teacher" defaultValue={sp.teacher ?? ""} className="field">
            <option value="">كل المعلمين</option>
            {teacherList.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          <select name="status" defaultValue={sp.status ?? ""} className="field">
            <option value="">كل الحالات</option>
            {Object.entries(STUDENT_STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <button className="btn btn-primary sm:col-span-4">اعرض</button>
        </form>
      </Card>

      <Card title="قايمة الطلاب">
        {rows.length === 0 ? (
          <EmptyState title="مفيش طلاب لسه" hint="أضف طالب من الفورم تحت — أو استورد من الشيت بعدين." icon="🧑‍🎓" />
        ) : (
          <div className="space-y-2">
            {rows.map((s) => {
              const last = s.packages[s.packages.length - 1];
              return (
                <Link key={s.id} href={`/students/${s.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 hover:bg-paper-2">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-brand">{s.name}</p>
                    <p className="text-xs text-ink-3">{s.teacherName} · {s.packages.length} باقة · {s.totalPrice > 0 ? `${s.totalPrice} ج.م` : "السعر فاضي"}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {s.dueNow ? <Badge tone="danger">عليه دفع</Badge> : null}
                    {last ? <Badge tone={STAGE_TONE[last.stage]}>{STAGE_LABEL[last.stage]} · باقي {last.remaining}</Badge> : <Badge tone="neutral">بدون باقة</Badge>}
                    {s.status !== "active" ? <Badge tone="warn">{STUDENT_STATUS_LABEL[s.status]}</Badge> : null}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </Card>

      <Card title="إضافة طالب" hint="الطالب الجديد بيدخل فاضي من الباقات، وبعدها تحدد باقته ومواعيده من صفحته.">
        <form action={createStudentAction} className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-bold text-ink-2">اسم الطالب<input name="name" required className="field mt-1" /></label>
          <label className="text-sm font-bold text-ink-2">المعلم
            <select name="teacherId" className="field mt-1" defaultValue="">
              <option value="">— اختار —</option>
              {teacherList.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-bold text-ink-2">مدة الحصة (دقيقة)<input name="minutes" type="number" defaultValue={45} className="field mt-1" /></label>
          <label className="text-sm font-bold text-ink-2">طريقة الدفع
            <select name="paymentMode" className="field mt-1" defaultValue="prepaid">
              <option value="prepaid">مقدم</option>
              <option value="postpaid">مؤخر</option>
            </select>
          </label>
          <label className="text-sm font-bold text-ink-2">اسم ولي الأمر<input name="parentName" className="field mt-1" /></label>
          <label className="text-sm font-bold text-ink-2">رقم واتساب ولي الأمر<input name="parentPhone" inputMode="tel" placeholder="01xxxxxxxxx" className="field mt-1" /></label>
          <label className="text-sm font-bold text-ink-2">توقيت الطالب
            <select name="timezone" className="field mt-1" defaultValue="Africa/Cairo">
              <option value="Africa/Cairo">مصر (+2/+3)</option>
              <option value="Asia/Muscat">عمان (+4)</option>
              <option value="Asia/Dubai">الإمارات (+4)</option>
              <option value="Asia/Riyadh">السعودية (+3)</option>
            </select>
          </label>
          <label className="text-sm font-bold text-ink-2">أول شهر<input name="month" type="month" defaultValue={currentMonthEgypt()} className="field mt-1" /></label>
          <label className="text-sm font-bold text-ink-2">عدد حصص الباقة<input name="sessionsCount" type="number" defaultValue={8} className="field mt-1" /></label>
          <label className="text-sm font-bold text-ink-2">سعر الباقة (ج.م)<input name="price" type="number" step="0.01" defaultValue={0} className="field mt-1" /></label>
          <div className="sm:col-span-2">
            <button className="btn btn-primary w-full">➕ ضيف الطالب</button>
          </div>
        </form>
      </Card>
    </div>
  );
}
