import { sql } from "drizzle-orm";
import { db } from "@/db";
import { backups } from "@/db/schema";
import { logAudit } from "@/lib/audit";
import { todayEgypt } from "@/lib/format";

/** جداول الداتا اللي بتاخد باك أب — بالترتيب (الأول أب قبل الابن) */
export const BACKUP_TABLES: string[] = [
  "users",
  "invitations",
  "password_resets",
  "role_permissions",
  "teachers",
  "teacher_monthly_rates",
  "parents",
  "students",
  "student_schedules",
  "packages",
  "package_counters",
  "package_payments",
  "ledger_entries",
  "sessions",
  "session_reports",
  "trial_sessions",
  "sheet_exports",
  "notifications",
  "parent_notes",
  "settings",
  "import_batches",
];

type RawRow = Record<string, unknown>;

async function readTable(table: string): Promise<RawRow[]> {
  const res = await db.execute(sql.raw(`select * from "${table}"`));
  return (res.rows as RawRow[]).map((row) => {
    const out: RawRow = {};
    for (const [k, v] of Object.entries(row)) {
      out[k] = v instanceof Date ? v.toISOString() : v;
    }
    return out;
  });
}

export type BackupPayload = {
  version: number;
  createdAt: string;
  app: string;
  tables: Record<string, RawRow[]>;
};

export async function createSnapshot(): Promise<BackupPayload> {
  const tables: Record<string, RawRow[]> = {};
  for (const table of BACKUP_TABLES) {
    tables[table] = await readTable(table);
  }
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    app: "منصة أثر",
    tables,
  };
}

export async function createBackup(opts: {
  kind: "auto_daily" | "manual";
  actorUserId?: number | null;
  actorName?: string | null;
}): Promise<{ id: number; recordsCount: number; sizeBytes: number }> {
  const payload = await createSnapshot();
  const json = JSON.stringify(payload);
  let recordsCount = 0;
  for (const rows of Object.values(payload.tables)) recordsCount += rows.length;

  const inserted = await db
    .insert(backups)
    .values({
      kind: opts.kind,
      payload: payload as never,
      tablesCount: Object.keys(payload.tables).length,
      recordsCount,
      sizeBytes: Buffer.byteLength(json, "utf8"),
      createdByUserId: opts.actorUserId ?? null,
      actorName: opts.actorName ?? null,
    })
    .returning({ id: backups.id });

  await logAudit({
    actorUserId: opts.actorUserId ?? null,
    actorName: opts.actorName ?? null,
    action: "backup.create",
    entity: "backups",
    entityId: inserted[0]?.id,
    after: { kind: opts.kind, recordsCount, sizeBytes: Buffer.byteLength(json, "utf8") },
  });

  return { id: inserted[0].id, recordsCount, sizeBytes: Buffer.byteLength(json, "utf8") };
}

/**
 * باك أب تلقائي يومي: لو مفيش نسخة أوتوماتيك النهاردة بتوقيت مصر، بيعمل واحدة.
 * بيتنده عليه عند فتح لوحة اليوم، وكمان من /api/cron/backup.
 */
export async function ensureDailyBackup(): Promise<{ created: boolean; id?: number }> {
  const today = todayEgypt();
  const res = await db.execute(sql`
    select b.id
    from backups b
    where b.kind = 'auto_daily'
      and to_char((b.created_at at time zone 'UTC') at time zone 'Africa/Cairo', 'YYYY-MM-DD') = ${today}
    limit 1
  `);
  if (res.rows.length > 0) return { created: false };
  const created = await createBackup({
    kind: "auto_daily",
    actorName: "النسخة التلقائية اليومية",
  });
  return { created: true, id: created.id };
}

/** إبقاء آخر 14 نسخة تلقائية و 30 يدوية */
export async function pruneBackups(): Promise<number> {
  const res = await db.execute(sql`
    with ranked as (
      select id, kind, row_number() over (
        partition by kind order by created_at desc
      ) as rn
      from backups
    )
    delete from backups b
    using ranked r
    where b.id = r.id
      and (r.kind = 'auto_daily' and r.rn > 14)
       or (r.kind = 'manual' and r.rn > 30)
    returning b.id
  `);
  return res.rows.length;
}

export async function restoreFromPayload(payload: unknown): Promise<{ restored: number }> {
  const snap = payload as BackupPayload;
  if (!snap || typeof snap !== "object" || !snap.tables) {
    throw new Error("ملف الباك أب غير صالح");
  }
  const order = BACKUP_TABLES.filter((t) => snap.tables[t]);
  let restored = 0;

  for (const table of order) {
    await db.execute(sql.raw(`delete from "${table}"`));
  }
  for (const table of order) {
    const rows = snap.tables[table];
    if (!rows || rows.length === 0) continue;
    const json = JSON.stringify(rows);
    await db.execute(
      sql`insert into ${sql.raw(`"${table}"`)} select * from jsonb_populate_recordset(null::${sql.raw(`"${table}"`)}, ${json}::jsonb)`,
    );
    restored += rows.length;
    await db.execute(sql.raw(
      `select setval(pg_get_serial_sequence('"${table}"','id'), coalesce((select max(id) from "${table}"), 1))`,
    ));
  }
  return { restored };
}
