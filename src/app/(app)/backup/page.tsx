import { desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { backups } from "@/db/schema";
import { requireManager } from "@/lib/auth";
import { BACKUP_TABLES } from "@/lib/backup";
import { createBackupNow, pruneBackupsNow } from "@/actions/data";
import { Badge, Card, ConfirmNotice, PageHeader } from "@/components/ui";
import { RestoreForm } from "./RestoreForm";

export const dynamic = "force-dynamic";

function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} كيلو`;
  return `${(bytes / 1024 / 1024).toFixed(2)} ميجا`;
}

export default async function BackupPage() {
  await requireManager();
  const rows = await db
    .select({
      id: backups.id,
      kind: backups.kind,
      tablesCount: backups.tablesCount,
      recordsCount: backups.recordsCount,
      sizeBytes: backups.sizeBytes,
      actorName: backups.actorName,
      createdAt: backups.createdAt,
    })
    .from(backups)
    .orderBy(desc(backups.createdAt))
    .limit(60);

  const [autoToday] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(backups)
    .where(sql`kind = 'auto_daily' and to_char((created_at at time zone 'UTC') at time zone 'Africa/Cairo', 'YYYY-MM-DD') = to_char(now() at time zone 'UTC' at time zone 'Africa/Cairo', 'YYYY-MM-DD')`);

  return (
    <div>
      <PageHeader
        icon="🛡️"
        title="الباك أب"
        subtitle="نسخة احتياطية كاملة من كل الداتا — تقدر تنزّلها وترجّعها في أي وقت."
        action={
          <form action={createBackupNow}>
            <button type="submit" className="btn btn-primary">
              💾 نسخة الآن
            </button>
          </form>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="card p-4">
          <p className="text-sm font-bold text-ink-2">النسخة التلقائية اليومية</p>
          <p className="num mt-2 text-2xl font-extrabold text-brand">
            {autoToday?.total ?? 0}
          </p>
          <p className="mt-1 text-xs text-ink-3">عدد النسخ المأخوذة النهاردة (المطلوب 1)</p>
        </div>
        <div className="card p-4">
          <p className="text-sm font-bold text-ink-2">عدد الجداول المشمولة</p>
          <p className="num mt-2 text-2xl font-extrabold text-brand">{BACKUP_TABLES.length}</p>
          <p className="mt-1 text-xs text-ink-3">كل جداول الداتا</p>
        </div>
        <div className="card p-4">
          <p className="text-sm font-bold text-ink-2">الاحتفاظ</p>
          <p className="mt-2 text-sm font-bold text-brand">١٤ تلقائية · ٣٠ يدوية</p>
          <form action={pruneBackupsNow} className="mt-2">
            <button type="submit" className="btn btn-ghost !min-h-10 !px-3 !text-sm">
              تنظيم النسخ القديمة
            </button>
          </form>
        </div>
      </div>

      <Card title="النسخ الموجودة" className="mb-6">
        {rows.length === 0 ? (
          <p className="text-sm text-ink-3">
            مفيش نسخة لسه — دوس «نسخة الآن» أو استنى النسخة التلقائية بعد أول دخول.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((b) => (
              <li key={b.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      {b.kind === "auto_daily" ? (
                        <Badge tone="brand">تلقائية</Badge>
                      ) : (
                        <Badge tone="gold">يدوية</Badge>
                      )}
                      <span className="num text-sm font-bold text-ink-2">
                        {b.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-3">
                      <span className="num">{b.recordsCount}</span> سجل ·{" "}
                      <span className="num">{b.tablesCount}</span> جدول ·{" "}
                      {sizeLabel(b.sizeBytes)} · {b.actorName ?? "النظام"}
                    </p>
                  </div>
                  <a
                    href={`/api/backup/${b.id}/download`}
                    className="btn btn-ghost !min-h-10 !px-3 !text-sm"
                    download
                  >
                    ⬇️ تنزيل JSON
                  </a>
                </div>
                <RestoreForm
                  backupId={b.id}
                  label={`${b.kind === "auto_daily" ? "تلقائية" : "يدوية"} · ${b.recordsCount} سجل`}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ConfirmNotice
        title="عن الباك أب"
        lines={[
          "نسخة تلقائية بتعمل نفسها مرة في اليوم أول ما حد يفتح لوحة اليوم، وكمان من /api/cron/backup لو عايز تربطها بمهام مجدولة.",
          "النسخة فيها كل الجداول زي ما هي — ولا حاجة بتتغير وقت أخد النسخة.",
          "الاستعادة للمدير بس ولازم تكتب «استعادة» بالحرف، وبتتسجل في سجل الحركات.",
          "النسخة التلقائية ما بتنزلش جواها نسخة الباك أب نفسها — عشان ما تكبرش بلا حدود.",
        ]}
      />
    </div>
  );
}
