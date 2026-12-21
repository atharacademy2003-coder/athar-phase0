"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  backups,
  importBatches,
  packageCounters,
  packagePayments,
  packages,
  settings,
  students,
  teacherMonthlyRates,
  teachers,
} from "@/db/schema";
import { logAudit } from "@/lib/audit";
import { getSessionUser, requireManager } from "@/lib/auth";
import { createBackup, pruneBackups, restoreFromPayload } from "@/lib/backup";
import {
  parseCsv,
  parseStudentsCsv,
  parseTeachersCsv,
  type StudentRowRaw,
  type TeacherRowRaw,
} from "@/lib/csv";
import { detectMinutesFromName } from "@/lib/duration";
import { currentMonthEgypt } from "@/lib/format";
import { ensureDefaultSettings, seedDemo, wipeDemo } from "@/lib/demo-data";

/* ==================== الاستيراد ==================== */

export type ImportState = { error?: string };

type BatchPayload = {
  kind: "teachers" | "students";
  month: string;
  defaultMinutes: number;
  rows: (TeacherRowRaw | StudentRowRaw)[];
};



function detectKind(headers: string[]): "teachers" | "students" | null {
  const hasStudent = headers.some((h) => h.includes("اسم الطالب"));
  if (hasStudent) return "students";
  const hasTeacher = headers.some((h) => h.includes("اسم المعلم") || h.includes("المعلم"));
  return hasTeacher ? "teachers" : null;
}

export async function previewImport(
  _prev: ImportState,
  formData: FormData,
): Promise<ImportState> {
  let actor;
  try {
    actor = await requireManager();
  } catch {
    return { error: "الصفحة دي للمدير بس" };
  }

  const file = formData.get("file");
  const pasted = String(formData.get("pasted") ?? "").trim();
  const month = String(formData.get("month") ?? currentMonthEgypt());
  const defaultMinutes = Number(formData.get("defaultMinutes") ?? 30);

  let text = pasted;
  let fileName = "لصق مباشر";
  if (file && typeof file === "object" && "text" in file && (file as File).size > 0) {
    const f = file as File;
    text = await f.text();
    fileName = f.name;
  }
  if (!text) return { error: "ارفع ملف CSV أو الصق محتواه" };

  const table = parseCsv(text);
  if (table.headers.length < 2 || table.rows.length === 0) {
    return { error: "الملف فاضي أو مش مقروء — لازم أول سطر يكون رؤوس الأعمدة" };
  }
  const kind = detectKind(table.headers);
  if (!kind) {
    return {
      error: "معرفتش أعرّف نوع الملف. لازم الملف فيه عمود «اسم المعلم» أو «اسم الطالب».",
    };
  }

  const rows =
    kind === "teachers"
      ? (parseTeachersCsv(table) as TeacherRowRaw[])
      : (parseStudentsCsv(table) as StudentRowRaw[]);

  const errorRows = rows.filter((r) => {
    if (kind === "teachers") {
      const row = r as TeacherRowRaw;
      return !row.name;
    }
    const row = r as StudentRowRaw;
    return !row.studentName || !row.teacherName;
  }).length;

  const inserted = await db
    .insert(importBatches)
    .values({
      kind,
      fileName,
      totalRows: rows.length,
      validRows: rows.length - errorRows,
      errorRows,
      status: "pending_review",
      payload: { kind, month, defaultMinutes, rows } as never,
      createdByUserId: actor.id,
      actorName: actor.name,
    })
    .returning({ id: importBatches.id });

  await logAudit({
    actorUserId: actor.id,
    actorName: actor.name,
    action: "import.preview",
    entity: "import_batches",
    entityId: inserted[0].id,
    after: { kind, rows: rows.length, fileName },
    reason: "رفع ملف لمراجعة قبل الحفظ",
  });

  redirect(`/import?batch=${inserted[0].id}`);
}

async function commitTeachers(
  rows: TeacherRowRaw[],
  month: string,
  actor: { id: number; name: string },
): Promise<{ created: number; updated: number; skipped: number }> {
  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const r of rows) {
    if (!r.name) {
      skipped += 1;
      continue;
    }
    const existing = await db.select().from(teachers).where(eq(teachers.name, r.name)).limit(1);
    const rate = r.hourlyRate;

    if (existing[0]) {
      const current = await db
        .select()
        .from(teacherMonthlyRates)
        .where(and(eq(teacherMonthlyRates.teacherId, existing[0].id), eq(teacherMonthlyRates.month, month)))
        .limit(1);
      const before = current[0]?.hourlyRate ?? null;
      if (rate !== null && String(before) !== String(rate)) {
        if (current[0]) {
          await db
            .update(teacherMonthlyRates)
            .set({ hourlyRate: String(rate) })
            .where(eq(teacherMonthlyRates.id, current[0].id));
        } else {
          await db
            .insert(teacherMonthlyRates)
            .values({ teacherId: existing[0].id, month, hourlyRate: String(rate) });
        }
        await logAudit({
          actorUserId: actor.id,
          actorName: actor.name,
          action: "teacher.rate.import",
          entity: "teachers",
          entityId: existing[0].id,
          before: { hourlyRate: before },
          after: { hourlyRate: rate },
          reason: `استيراد أجر الساعة لشهر ${month}`,
        });
        updated += 1;
      }
    } else {
      const ins = await db
        .insert(teachers)
        .values({ name: r.name, scope: "all", status: "active" })
        .returning({ id: teachers.id });
      await db.insert(teacherMonthlyRates).values({
        teacherId: ins[0].id,
        month,
        hourlyRate: String(rate ?? 0),
      });
      await logAudit({
        actorUserId: actor.id,
        actorName: actor.name,
        action: "teacher.create",
        entity: "teachers",
        entityId: ins[0].id,
        after: { name: r.name, hourlyRate: rate },
        reason: "استيراد معلم جديد من الملف",
      });
      created += 1;
    }
  }
  return { created, updated, skipped };
}

async function commitStudents(
  rows: StudentRowRaw[],
  month: string,
  defaultMinutes: number,
  actor: { id: number; name: string },
): Promise<{ created: number; updated: number; skipped: number; newTeachers: number }> {
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let newTeachers = 0;
  const teacherIdCache = new Map<string, number | null>();

  for (const r of rows) {
    if (!r.studentName || !r.teacherName) {
      skipped += 1;
      continue;
    }

    let teacherId = teacherIdCache.get(r.teacherName) ?? null;
    if (teacherId === null && !teacherIdCache.has(r.teacherName)) {
      const t = await db.select().from(teachers).where(eq(teachers.name, r.teacherName)).limit(1);
      if (t[0]) {
        teacherId = t[0].id;
      } else {
        const ins = await db
          .insert(teachers)
          .values({ name: r.teacherName, scope: "all", status: "active" })
          .returning({ id: teachers.id });
        teacherId = ins[0].id;
        await db.insert(teacherMonthlyRates).values({
          teacherId,
          month,
          hourlyRate: String(r.hourlyRate ?? 0),
        });
        await logAudit({
          actorUserId: actor.id,
          actorName: actor.name,
          action: "teacher.create",
          entity: "teachers",
          entityId: teacherId,
          after: { name: r.teacherName },
          reason: "استيراد — المعلم ظهر لأول مرة من ملف الطلاب",
        });
        newTeachers += 1;
      }
      teacherIdCache.set(r.teacherName, teacherId);
    }

    const minutes = detectMinutesFromName(r.studentName) ?? defaultMinutes;
    const sheetStats = {
      hourlyRate: r.hourlyRate,
      carriedSessions: r.carriedSessions,
      monthlySessions: r.monthlySessions,
      recordedSessions: r.recordedSessions,
      totalMinutes: r.totalMinutes,
      totalSessions: r.totalSessions,
      remainingSessions: r.remainingSessions,
      completed: r.completed,
      wage: r.wage,
      gift: r.gift,
      discount: r.discount,
      scheduleText: r.scheduleText,
    };

    const existing = await db
      .select()
      .from(students)
      .where(and(eq(students.name, r.studentName), eq(students.teacherId, teacherId as number)))
      .limit(1);

    if (existing[0]) {
      const before = {
        scheduleText: existing[0].scheduleText,
        sessionMinutes: existing[0].sessionMinutes,
        hourlyRate: existing[0].hourlyRate,
      };
      const after = {
        scheduleText: r.scheduleText,
        sessionMinutes: minutes,
        hourlyRate: String(r.hourlyRate ?? existing[0].hourlyRate),
      };
      const changed =
        before.scheduleText !== after.scheduleText ||
        before.sessionMinutes !== after.sessionMinutes ||
        String(before.hourlyRate) !== after.hourlyRate;

      if (changed) {
        await db
          .update(students)
          .set({
            scheduleText: r.scheduleText || existing[0].scheduleText,
            sessionMinutes: minutes,
            hourlyRate: String(r.hourlyRate ?? existing[0].hourlyRate),
            lastSheetStats: sheetStats as never,
          })
          .where(eq(students.id, existing[0].id));
        await logAudit({
          actorUserId: actor.id,
          actorName: actor.name,
          action: "student.update",
          entity: "students",
          entityId: existing[0].id,
          before,
          after,
          reason: `استيراد من ملف الطلاب لشهر ${month}`,
        });
        updated += 1;
      } else {
        await db
          .update(students)
          .set({ lastSheetStats: sheetStats as never })
          .where(eq(students.id, existing[0].id));
      }

      // تحديث باقة الشهر لو موجودة
      const pkg = await db
        .select()
        .from(packages)
        .where(and(eq(packages.studentId, existing[0].id), eq(packages.month, month)))
        .limit(1);
      if (pkg[0] && r.monthlySessions !== null && pkg[0].sessionsCount !== r.monthlySessions) {
        await db
          .update(packages)
          .set({ sessionsCount: r.monthlySessions })
          .where(eq(packages.id, pkg[0].id));
        await db
          .update(packageCounters)
          .set({ carriedIn: r.carriedSessions ?? 0 })
          .where(eq(packageCounters.packageId, pkg[0].id));
        await logAudit({
          actorUserId: actor.id,
          actorName: actor.name,
          action: "package.update",
          entity: "packages",
          entityId: pkg[0].id,
          before: { sessionsCount: pkg[0].sessionsCount, carriedIn: null },
          after: { sessionsCount: r.monthlySessions, carriedIn: r.carriedSessions ?? 0 },
          reason: `استيراد عدد حصص باقة ${month}`,
        });
      }
    } else {
      const ins = await db
        .insert(students)
        .values({
          teacherId: teacherId as number,
          name: r.studentName,
          scheduleText: r.scheduleText,
          sessionMinutes: minutes,
          hourlyRate: String(r.hourlyRate ?? 0),
          status: "active",
          lastSheetStats: sheetStats as never,
        })
        .returning({ id: students.id });
      await logAudit({
        actorUserId: actor.id,
        actorName: actor.name,
        action: "student.create",
        entity: "students",
        entityId: ins[0].id,
        after: { name: r.studentName, teacherId, minutes, hourlyRate: r.hourlyRate },
        reason: "استيراد طالب جديد من الملف",
      });

      if (r.monthlySessions !== null && r.monthlySessions > 0) {
        const pkg = await db
          .insert(packages)
          .values({
            studentId: ins[0].id,
            month,
            sessionsCount: r.monthlySessions,
            price: "0",
            status: "open",
            paymentStatus: "postpaid",
          })
          .returning({ id: packages.id });
        await db.insert(packageCounters).values({
          packageId: pkg[0].id,
          carriedIn: r.carriedSessions ?? 0,
          consumed: 0,
        });
        await logAudit({
          actorUserId: actor.id,
          actorName: actor.name,
          action: "package.create",
          entity: "packages",
          entityId: pkg[0].id,
          after: { month, sessionsCount: r.monthlySessions, carriedIn: r.carriedSessions ?? 0 },
          reason: "استيراد — باقة الشهر من الملف (السعر فاضي لحد ما الإدارة تكتبه)",
        });
      }
      created += 1;
    }
  }
  return { created, updated, skipped, newTeachers };
}

export async function commitImport(formData: FormData): Promise<void> {
  const actor = await requireManager();
  const batchId = Number(formData.get("batchId"));
  const rows = await db.select().from(importBatches).where(eq(importBatches.id, batchId)).limit(1);
  const batch = rows[0];
  if (!batch || batch.status !== "pending_review") return;

  const payload = batch.payload as unknown as BatchPayload;
  const excludedParam = String(formData.get("excluded") ?? "");
  const excluded = new Set(
    excludedParam
      .split(",")
      .map((v) => Number(v.trim()))
      .filter((v) => Number.isInteger(v) && v >= 0),
  );

  let result: { created: number; updated: number; skipped: number; newTeachers?: number };

  if (payload.kind === "teachers") {
    const rows = (payload.rows as TeacherRowRaw[]).filter((_, i) => !excluded.has(i));
    result = await commitTeachers(rows, payload.month, actor);
  } else {
    const rows = (payload.rows as StudentRowRaw[]).filter((_, i) => !excluded.has(i));
    result = await commitStudents(rows, payload.month, payload.defaultMinutes, actor);
  }

  await db
    .update(importBatches)
    .set({ status: "committed", committedAt: new Date() })
    .where(eq(importBatches.id, batchId));
  await logAudit({
    actorUserId: actor.id,
    actorName: actor.name,
    action: "import.commit",
    entity: "import_batches",
    entityId: batchId,
    after: result,
    reason: "تأكيد الاستيراد بعد المراجعة",
  });

  revalidatePath("/import");
  revalidatePath("/dashboard");
  revalidatePath("/students");
  revalidatePath("/teachers");
  redirect(`/import?done=${encodeURIComponent(JSON.stringify(result))}`);
}

export async function rejectImport(formData: FormData): Promise<void> {
  const actor = await requireManager();
  const batchId = Number(formData.get("batchId"));
  await db.update(importBatches).set({ status: "rejected" }).where(eq(importBatches.id, batchId));
  await logAudit({
    actorUserId: actor.id,
    actorName: actor.name,
    action: "import.reject",
    entity: "import_batches",
    entityId: batchId,
    reason: "رفض الاستيراد قبل الحفظ",
  });
  revalidatePath("/import");
  redirect("/import");
}

/* ==================== الباك أب ==================== */

export async function createBackupNow(): Promise<void> {
  const actor = await getSessionUser();
  await createBackup({
    kind: "manual",
    actorUserId: actor?.id ?? null,
    actorName: actor?.name ?? null,
  });
  await pruneBackups();
  revalidatePath("/backup");
}

export type RestoreState = { error?: string; ok?: boolean };

export async function restoreBackup(_prev: RestoreState, formData: FormData): Promise<RestoreState> {
  let actor;
  try {
    actor = await requireManager();
  } catch {
    return { error: "الصفحة دي للمدير بس" };
  }
  const backupId = Number(formData.get("backupId"));
  const confirmText = String(formData.get("confirmText") ?? "").trim();
  if (confirmText !== "استعادة") {
    return { error: 'لازم تكتب «استعادة» بالحرف عشان نعرف إنك متأكد' };
  }

  const rows = await db.select().from(backups).where(eq(backups.id, backupId)).limit(1);
  const backup = rows[0];
  if (!backup) return { error: "النسخة مش موجودة" };

  const before = await createSnapshotSafe();
  try {
    const res = await restoreFromPayload(backup.payload);
    await logAudit({
      actorUserId: actor.id,
      actorName: actor.name,
      action: "backup.restore",
      entity: "backups",
      entityId: backupId,
      before: { records: before },
      after: { restored: res.restored },
      reason: "استعادة نسخة احتياطية",
    });
  } catch {
    return { error: "الاستعادة فشلت — الداتا الحالية سليمة ومفيش حاجة اتغيرت" };
  }

  revalidatePath("/backup");
  revalidatePath("/dashboard");
  return { ok: true };
}

async function createSnapshotSafe(): Promise<number> {
  try {
    const { createSnapshot } = await import("@/lib/backup");
    const snap = await createSnapshot();
    let total = 0;
    for (const rows of Object.values(snap.tables)) total += rows.length;
    return total;
  } catch {
    return 0;
  }
}

export async function pruneBackupsNow(): Promise<void> {
  await requireManager();
  await pruneBackups();
  revalidatePath("/backup");
}

/* ==================== النسخة التجريبية ==================== */

export async function seedDemoAction(): Promise<void> {
  const actor = await getSessionUser();
  await ensureDefaultSettings();
  await seedDemo(actor?.name ?? null);
  await createBackup({
    kind: "manual",
    actorUserId: actor?.id ?? null,
    actorName: actor?.name ?? null,
  });
  revalidatePath("/dashboard");
  revalidatePath("/students");
  revalidatePath("/teachers");
  redirect("/dashboard?demo=1");
}

export async function wipeDemoAction(): Promise<void> {
  const actor = await getSessionUser();
  await wipeDemo(actor?.id ?? null, actor?.name ?? null);
  revalidatePath("/dashboard");
  revalidatePath("/students");
  revalidatePath("/teachers");
  redirect("/dashboard?demo=0");
}

/* ==================== الإعدادات ==================== */

export type SettingsState = { error?: string; ok?: boolean };

export async function saveSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const actor = await getSessionUser();
  if (!actor || actor.role !== "manager") return { error: "الإعدادات للمدير بس" };

  const academyName = String(formData.get("academyName") ?? "").trim();
  const tagline = String(formData.get("tagline") ?? "").trim();
  const recordWindowHours = Number(formData.get("recordWindowHours") ?? 6);
  const closeAfterDays = Number(formData.get("closeAfterDays") ?? 1);

  if (!academyName) return { error: "اكتب اسم الأكاديمية" };
  if (!Number.isFinite(recordWindowHours) || recordWindowHours < 0 || recordWindowHours > 48) {
    return { error: "نافذة التسجيل لازم تكون بين 0 و 48 ساعة" };
  }

  const beforeRows = await db.select().from(settings).where(eq(settings.key, "academy")).limit(1);
  await logAudit({
    actorUserId: actor.id,
    actorName: actor.name,
    action: "settings.update",
    entity: "settings",
    before: beforeRows[0]?.value ?? null,
    after: { name: academyName, tagline, recordWindowHours, closeAfterDays },
    reason: "تحديث الإعدادات",
  });

  await db
    .insert(settings)
    .values({ key: "academy", value: { name: academyName, tagline } })
    .onConflictDoUpdate({ target: settings.key, set: { value: { name: academyName, tagline }, updatedAt: new Date() } });
  await db
    .insert(settings)
    .values({ key: "rules", value: { recordWindowHours, closeAfterDays, currency: "EGP" } })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: { recordWindowHours, closeAfterDays, currency: "EGP" }, updatedAt: new Date() },
    });

  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return { ok: true };
}
