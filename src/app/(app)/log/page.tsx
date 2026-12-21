import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { requireManager } from "@/lib/auth";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

const ACTION_LABEL: Record<string, string> = {
  "auth.login": "دخول",
  "auth.logout": "خروج",
  "user.create": "إنشاء حساب",
  "teacher.create": "إضافة معلم",
  "teacher.rate.import": "تحديث أجر معلم",
  "student.create": "إضافة طالب",
  "student.update": "تعديل طالب",
  "package.create": "إنشاء باقة",
  "package.update": "تعديل باقة",
  "import.preview": "رفع ملف للمراجعة",
  "import.commit": "تأكيد الاستيراد",
  "import.reject": "رفض الاستيراد",
  "backup.create": "أخذ نسخة احتياطية",
  "backup.download": "تنزيل نسخة",
  "backup.restore": "استعادة نسخة",
  "demo.seed": "إدخال نسخة تجريبية",
  "demo.wipe": "تشيل النسخة التجريبية",
  "settings.update": "تحديث الإعدادات",
};

export default async function LogPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string }>;
}) {
  await requireManager();
  const sp = await searchParams;
  const filter = sp.action ?? "";

  const rows = await db
    .select()
    .from(auditLog)
    .where(filter ? eq(auditLog.action, filter) : undefined)
    .orderBy(desc(auditLog.createdAt))
    .limit(200);

  const actions = Object.keys(ACTION_LABEL);

  return (
    <div>
      <PageHeader
        icon="📜"
        title="سجل الحركات"
        subtitle="مين عمل إيه وإمتى — مع القيمة قبل وبعد في أي تعديل."
      />

      <Card className="mb-6">
        <div className="flex flex-wrap gap-2">
          <a href="/log" className={`btn !min-h-10 !px-3 !text-sm ${filter ? "btn-ghost" : "btn-primary"}`}>
            الكل
          </a>
          {actions.map((a) => (
            <a
              key={a}
              href={`/log?action=${encodeURIComponent(a)}`}
              className={`btn !min-h-10 !px-3 !text-sm ${filter === a ? "btn-primary" : "btn-ghost"}`}
            >
              {ACTION_LABEL[a]}
            </a>
          ))}
        </div>
      </Card>

      <Card>
        {rows.length === 0 ? (
          <EmptyState title="مفيش حركات مسجلة لسه" icon="📜" />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="brand">{ACTION_LABEL[r.action] ?? r.action}</Badge>
                  <span className="font-bold">{r.actorName ?? "النظام"}</span>
                  <span className="text-sm text-ink-3">
                    على {r.entity}
                    {r.entityId ? ` #${r.entityId}` : ""}
                  </span>
                  <span className="num ms-auto text-xs text-ink-3">
                    {r.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC
                  </span>
                </div>
                {r.reason ? <p className="mt-1 text-sm text-ink-2">السبب: {r.reason}</p> : null}
                {r.before || r.after ? (
                  <pre className="mt-2 overflow-x-auto rounded-xl bg-paper-2 p-3 text-xs text-ink-2" dir="ltr">
                    {JSON.stringify({ before: r.before, after: r.after }, null, 1)}
                  </pre>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
