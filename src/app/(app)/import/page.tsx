import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { importBatches } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import type { ImportState } from "@/actions/data";
import { detectMinutesFromName } from "@/lib/duration";
import { currentMonthEgypt, monthLabel } from "@/lib/format";
import { Badge, Card, ConfirmNotice, PageHeader } from "@/components/ui";
import { ReviewTable, type ReviewRow } from "./ReviewTable";
import { ImportForm } from "./ImportForm";

export const dynamic = "force-dynamic";

type TeacherRowRaw = { name: string; hourlyRate: number | null; warnings: string[] };
type StudentRowRaw = {
  teacherName: string;
  studentName: string;
  scheduleText: string;
  hourlyRate: number | null;
  carriedSessions: number | null;
  monthlySessions: number | null;
  wage: number | null;
  gift: number | null;
  discount: number | null;
  warnings: string[];
};

function buildRows(
  kind: "teachers" | "students",
  defaultMinutes: number,
  raw: unknown,
): ReviewRow[] {
  if (kind === "teachers") {
    return (raw as TeacherRowRaw[]).map((r, i) => ({
      i,
      label: r.name,
      teacher: r.name,
      schedule: "",
      minutes: null,
      rate: r.hourlyRate,
      carried: null,
      monthly: null,
      wage: null,
      gift: null,
      discount: null,
      warnings: r.warnings ?? [],
      invalid: !r.name,
    }));
  }
  return (raw as StudentRowRaw[]).map((r, i) => {
    const detected = detectMinutesFromName(r.studentName);
    const warnings = [...(r.warnings ?? [])];
    if (!detected) warnings.push("المدة مش مكتوبة في الاسم — هتاخد المدة الافتراضية");
    return {
      i,
      label: r.studentName,
      teacher: r.teacherName,
      schedule: r.scheduleText,
      minutes: detected ?? defaultMinutes,
      rate: r.hourlyRate,
      carried: r.carriedSessions,
      monthly: r.monthlySessions,
      wage: r.wage,
      gift: r.gift,
      discount: r.discount,
      warnings,
      invalid: !r.studentName || !r.teacherName,
    };
  });
}

export default async function ImportPage({
  searchParams,
}: {
  searchParams: Promise<{ batch?: string; done?: string }>;
}) {
  const sp = await searchParams;
  const user = await getSessionUser();
  const batches = await db
    .select()
    .from(importBatches)
    .orderBy(desc(importBatches.createdAt))
    .limit(12);

  const activeId = sp.batch ? Number(sp.batch) : null;
  const active = activeId
    ? (await db.select().from(importBatches).where(eq(importBatches.id, activeId)).limit(1))[0]
    : null;

  let doneSummary: { created: number; updated: number; skipped: number; newTeachers?: number } | null =
    null;
  if (sp.done) {
    try {
      doneSummary = JSON.parse(decodeURIComponent(sp.done));
    } catch {
      doneSummary = null;
    }
  }

  const initialState: ImportState = {};
  const activePayload = active?.payload as
    | { kind: "teachers" | "students"; month: string; defaultMinutes: number; rows: unknown }
    | undefined;

  return (
    <div>
      <PageHeader
        icon="📥"
        title="استيراد الداتا"
        subtitle="ارفع ملف الشيت (CSV) — هيظهر لك جدول مراجعة بالتغييرات قبل أي كتابة."
      />

      {doneSummary ? (
        <div className="mb-6 rounded-2xl border border-ok/30 bg-ok-soft p-4 text-sm font-bold text-ok">
          ✅ الحفظ تم — جديد: <span className="num">{doneSummary.created}</span> · تحديث:{" "}
          <span className="num">{doneSummary.updated}</span> · تم تخطيه:{" "}
          <span className="num">{doneSummary.skipped}</span>
          {doneSummary.newTeachers ? (
            <>
              {" "}
              · معلمين جدد: <span className="num">{doneSummary.newTeachers}</span>
            </>
          ) : null}
          <Link href="/dashboard" className="btn btn-ghost !min-h-10 mt-3 !px-3 !text-sm">
            افتح لوحة اليوم
          </Link>
        </div>
      ) : null}

      {active && active.status === "pending_review" && activePayload ? (
        <div className="mb-8">
          <ReviewTable
            batchId={active.id}
            kind={activePayload.kind}
            month={activePayload.month}
            rows={buildRows(activePayload.kind, activePayload.defaultMinutes, activePayload.rows)}
          />
        </div>
      ) : null}

      <Card
        title="1) ارفع الملف"
        hint="مفيش حاجة تتكتب في قاعدة البيانات لحد ما تعمل «تأكيد الحفظ» في جدول المراجعة."
        className="mb-6"
      >
        <ImportForm />
      </Card>

      <ConfirmNotice
        title="قواعد الاستيراد"
        lines={[
          "الملف لازم أول سطر فيه رؤوس الأعمدة زي ملف الشيت بالحرف.",
          "المعلم بيتعرّف بالاسم بالظبط — لو الاسم مكتوب بشكل مختلف هيتضاف جديد.",
          "الطالب بيتعرّف بـ (المعلم + الاسم) — عشان فيه أسماء متشابهة.",
          "أسعار الباقات ما بتستوردهاش من الشيت — الشيت ما فيهوش أسعار باقات، دي من الإدارة.",
          `الشهر المختار بيتحط على الباقات المُستوردة — حاليًا ${monthLabel(currentMonthEgypt())}.`,
        ]}
      />

      <Card title="الرفوعات السابقة" className="mt-6">
        {batches.length === 0 ? (
          <p className="text-sm text-ink-3">مفيش رفع لسه.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>الملف</th>
                  <th>النوع</th>
                  <th>الصفوف</th>
                  <th>الحالة</th>
                  <th>اللي عمله</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className="font-bold">{b.fileName}</td>
                    <td>{b.kind === "teachers" ? "معلمين" : "طلاب"}</td>
                    <td className="num">
                      {b.totalRows} (سليم {b.validRows})
                    </td>
                    <td>
                      {b.status === "committed" ? (
                        <Badge tone="ok">تم الحفظ</Badge>
                      ) : b.status === "pending_review" ? (
                        <Badge tone="warn">بانتظار المراجعة</Badge>
                      ) : (
                        <Badge tone="neutral">مرفوض</Badge>
                      )}
                    </td>
                    <td>{b.actorName ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-6 text-xs text-ink-3">
        الدخول حاليًا: {user?.name}. الاستيراد للمدير بس — وكل تغيير بيتسجل في سجل الحركات.
      </p>
    </div>
  );
}
