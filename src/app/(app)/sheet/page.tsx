import Link from "next/link";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { sessions, students, teachers } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { financeSnapshot } from "@/lib/queries";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { currentMonthEgypt, monthLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

const DAY_LETTER: Record<number, string> = { 0: "ح", 1: "ن", 2: "ث", 3: "ر", 4: "خ", 5: "ج", 6: "س" };

function cellOf(status: string, minutes: number, counted: boolean): string {
  if (status === "excused_absent") return "ع";
  if (status === "postponed") return "ن";
  if (status === "cancelled") return "—";
  if (status === "absent") return "غ";
  if (status === "done") return counted ? String(minutes) : `${minutes}*`;
  return "";
}

export default async function SheetPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; teacher?: string }>;
}) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "sheet");

  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : currentMonthEgypt();
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const start = `${month}-01`;
  const end = `${month}-${String(daysInMonth).padStart(2, "0")}`;

  const teacherRows = await db.select({ id: teachers.id, name: teachers.name }).from(teachers).orderBy(asc(teachers.name));
  const activeTeacherId = Number(sp.teacher ?? teacherRows[0]?.id ?? 0);
  const teacher = teacherRows.find((t) => t.id === activeTeacherId) ?? null;

  const finance = await financeSnapshot();
  const mine = finance.filter((s) => s.teacherId === activeTeacherId && s.status !== "disabled");

  const sessionRows = teacher
    ? await db
        .select({
          studentId: sessions.studentId,
          date: sessions.date,
          minutes: sessions.minutes,
          status: sessions.status,
          countedAt: sessions.countedAt,
        })
        .from(sessions)
        .where(and(eq(sessions.teacherId, activeTeacherId), gte(sessions.date, start), lte(sessions.date, end)))
    : [];

  const grid = new Map<number, Map<number, { text: string; tone: string }>>();
  let totalMinutes = 0;
  let totalCounted = 0;
  for (const s of sessionRows) {
    const day = Number(s.date.slice(8, 10));
    const byDay = grid.get(s.studentId) ?? new Map<number, { text: string; tone: string }>();
    const text = cellOf(s.status, s.minutes, Boolean(s.countedAt));
    if (!text) continue;
    const tone =
      s.status === "absent" ? "bg-danger-soft text-danger" : s.status === "excused_absent" ? "bg-paper-2 text-ink-3" : s.status === "postponed" ? "bg-warn-soft text-warn" : s.countedAt ? "bg-ok-soft text-ok" : "bg-gold-soft text-[#8a6d14]";
    byDay.set(day, { text, tone });
    grid.set(s.studentId, byDay);
    if (s.countedAt && (s.status === "done" || s.status === "absent")) {
      totalMinutes += s.minutes;
      totalCounted += 1;
    }
  }

  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  return (
    <div className="space-y-5">
      <PageHeader
        icon="📄"
        title="الشيت"
        subtitle="شكل شيتات المعلمين: الطالب في سطر، وأيام الشهر جانب بعض، وكل خانة فيها دقايق الحصة أو علامة الغياب."
      />

      <Card>
        <div className="flex flex-wrap items-end gap-2">
          <form method="get" className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-bold text-ink-2">
              الشهر
              <input type="month" name="month" defaultValue={month} className="field mt-1 !max-w-48" />
            </label>
            <label className="text-xs font-bold text-ink-2">
              المعلم
              <select name="teacher" defaultValue={String(activeTeacherId)} className="field mt-1 !max-w-56">
                {teacherRows.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </label>
            <button className="btn btn-primary">اعرض</button>
          </form>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {teacherRows.map((t) => (
            <Link
              key={t.id}
              href={`/sheet?month=${month}&teacher=${t.id}`}
              className={`rounded-full px-3 py-1.5 text-xs font-bold ${t.id === activeTeacherId ? "bg-brand text-white" : "bg-paper-2 text-ink-2"}`}
            >
              {t.name}
            </Link>
          ))}
        </div>
      </Card>

      {!teacher ? (
        <EmptyState title="مفيش معلمين لسه" hint="ضيف معلم الأول من صفحة المعلمين." icon="📄" />
      ) : mine.length === 0 ? (
        <EmptyState title={`${teacher.name} مالوش طلاب لسه`} hint="ضيف طلاب من صفحة الطلاب واختار المعلم ده." icon="🧑‍🎓" />
      ) : (
        <Card title={`شيت ${teacher.name} — ${monthLabel(month)}`} hint="الخانة الخضراء = حصة محسوبة، الصفراء = اتسجلت ولسه ما اتبعتتش، غ = غياب بدون عذر، ع = غياب بعذر، ن = اتنقلت.">
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th className="sticky right-0 bg-paper-2">الطالب</th>
                  {days.map((d) => (
                    <th key={d} className="!px-1 !text-center !text-xs">
                      <span className="num">{d}</span>
                      <span className="block text-[10px] font-normal text-ink-3">{DAY_LETTER[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}</span>
                    </th>
                  ))}
                  <th className="!text-center">المرحّل</th>
                  <th className="!text-center">حصص الشهر</th>
                  <th className="!text-center">المستهلك</th>
                  <th className="!text-center">الباقي</th>
                  <th className="!text-center">الدفع</th>
                </tr>
              </thead>
              <tbody>
                {mine.map((s) => {
                  const pkg = s.packages.find((p) => p.month === month) ?? s.packages[s.packages.length - 1];
                  const byDay = grid.get(s.id);
                  return (
                    <tr key={s.id}>
                      <td className="sticky right-0 bg-white font-bold">
                        <Link href={`/students/${s.id}`} className="text-brand">{s.name}</Link>
                      </td>
                      {days.map((d) => {
                        const cell = byDay?.get(d);
                        return (
                          <td key={d} className="!px-0.5 !text-center">
                            {cell ? <span className={`num inline-block min-w-6 rounded px-1 py-0.5 text-xs font-bold ${cell.tone}`}>{cell.text}</span> : <span className="text-ink-3">·</span>}
                          </td>
                        );
                      })}
                      <td className="num !text-center">{pkg?.carriedIn ?? 0}</td>
                      <td className="num !text-center">{pkg?.sessionsCount ?? 0}</td>
                      <td className="num !text-center">{pkg?.consumed ?? 0}</td>
                      <td className="num !text-center font-bold">{pkg?.remaining ?? 0}</td>
                      <td className="!text-center text-xs">{pkg ? (pkg.paid === "paid" ? "مدفوع" : pkg.paid === "partial" ? "جزئي" : "مش مدفوع") : "—"}</td>
                    </tr>
                  );
                })}
                <tr>
                  <td className="sticky right-0 bg-paper-2 font-bold">الإجمالي</td>
                  <td colSpan={days.length} className="!text-center text-xs text-ink-2">
                    {totalCounted} حصة محسوبة · <span className="num">{totalMinutes}</span> دقيقة
                  </td>
                  <td colSpan={5} />
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
