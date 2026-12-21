import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { settings, students, teachers } from "@/db/schema";
import { requireManager } from "@/lib/auth";
import { seedDemoAction, wipeDemoAction } from "@/actions/data";
import { Card, ConfirmNotice, PageHeader } from "@/components/ui";
import { SettingsForm } from "./SettingsForm";

export const dynamic = "force-dynamic";

async function readSetting(key: string): Promise<Record<string, unknown> | null> {
  const rows = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  return (rows[0]?.value as Record<string, unknown>) ?? null;
}

export default async function SettingsPage() {
  await requireManager();

  const academy = (await readSetting("academy")) ?? {};
  const rules = (await readSetting("rules")) ?? {};
  const phase = (await readSetting("phase")) ?? {};

  const [demoTeachers] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(teachers)
    .where(eq(teachers.isDemo, true));
  const [demoStudents] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(students)
    .where(eq(students.isDemo, true));

  const hasDemo = (demoTeachers?.total ?? 0) + (demoStudents?.total ?? 0) > 0;

  return (
    <div>
      <PageHeader icon="⚙️" title="الإعدادات" subtitle="بيانات الأكاديمية وقواعد الشغل الأساسية." />

      <Card title="بيانات الأكاديمية وقواعد الشغل" className="mb-6">
        <SettingsForm
          academyName={(academy.name as string) ?? "أكاديمية أثر"}
          tagline={(academy.tagline as string) ?? ""}
          recordWindowHours={Number(rules.recordWindowHours ?? 6)}
          closeAfterDays={Number(rules.closeAfterDays ?? 1)}
        />
      </Card>

      <Card title="النسخة التجريبية" className="mb-6" hint="بيانات وهمية بالكامل — أسماء بلاحقة «نموذجي».">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <span className="badge bg-paper-3 text-ink-2">
            معلمين تجريبيين: <span className="num">{demoTeachers?.total ?? 0}</span>
          </span>
          <span className="badge bg-paper-3 text-ink-2">
            طلاب تجريبيين: <span className="num">{demoStudents?.total ?? 0}</span>
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <form action={seedDemoAction}>
            <button type="submit" className="btn btn-gold w-full">
              🧪 {hasDemo ? "زيادة" : "أدخل"} نسخة تجريبية
            </button>
          </form>
          <form action={wipeDemoAction}>
            <button type="submit" className="btn btn-ghost w-full" disabled={!hasDemo}>
              🧹 تشيل النسخة التجريبية
            </button>
          </form>
        </div>
      </Card>

      <ConfirmNotice
        title="المرحلة الحالية وما بعدها"
        lines={[
          `المرحلة: ${(phase.label as string) ?? "المرحلة 0"}`,
          "المرحلة 1: حسابات المعلمين والمشرفين وولي الأمر بالدعوات + الاسترجاع + الصلاحيات.",
          "المرحلة 2: الباقات والفلوس (مقدم/مؤخر، المرحّل، القيود العكسية) والتقارير المالية.",
          "المرحلة 3: شاشة المعلم (سجل الحصة + تقرير + مشاركة واتساب) + توليد الشيت للقراءة.",
          "المرحلة 4: الشكل النهائي على كل الصفحات + التقارير التحليلية.",
        ]}
      />
    </div>
  );
}
