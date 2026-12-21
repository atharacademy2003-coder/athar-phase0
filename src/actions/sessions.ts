"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  parents,
  sessionReports,
  sessions,
  studentSchedules,
  students,
  teachers,
} from "@/db/schema";
import { logAudit } from "@/lib/audit";
import { getSessionUser, type SessionUser } from "@/lib/auth";
import { getRules, getAcademyName, teacherForUser } from "@/lib/queries";
import { dateLabel, weekdayOf } from "@/lib/format";
import { buildReportMessage, type ReportType } from "@/lib/reports";
import { waNumber } from "@/lib/academics";
import { cairoInstant, sessionAccess } from "@/lib/session-access";

/* ==================== توليد حصص الشهر ==================== */

export async function generateMonthAction(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user || user.role !== "manager") redirect("/dashboard");

  const month = String(formData.get("month") ?? "").trim();
  const teacherId = Number(formData.get("teacherId") ?? 0);
  if (!/^\d{4}-\d{2}$/.test(month)) redirect("/sessions?gen=bad");

  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = `${month}-${String(lastDay).padStart(2, "0")}`;

  const studentRows = await db
    .select({
      id: students.id,
      teacherId: students.teacherId,
      name: students.name,
      sessionMinutes: students.sessionMinutes,
    })
    .from(students)
    .where(and(eq(students.status, "active"), teacherId ? eq(students.teacherId, teacherId) : sql`true`));

  const ids = studentRows.map((s) => s.id);
  const schedules = ids.length
    ? await db.select().from(studentSchedules).where(inArray(studentSchedules.studentId, ids))
    : [];
  const byStudent = new Map<number, typeof schedules>();
  for (const s of schedules) {
    const list = byStudent.get(s.studentId) ?? [];
    list.push(s);
    byStudent.set(s.studentId, list);
  }

  const existing = await db
    .select({ studentId: sessions.studentId, date: sessions.date, startTime: sessions.startTime })
    .from(sessions)
    .where(and(gte(sessions.date, start), lte(sessions.date, end)));
  const seen = new Set(existing.map((e) => `${e.studentId}|${e.date}|${e.startTime}`));

  const toInsert: {
    studentId: number;
    teacherId: number;
    date: string;
    startTime: string;
    minutes: number;
    status: string;
    source: string;
  }[] = [];

  let withoutSchedule = 0;
  for (const s of studentRows) {
    const list = byStudent.get(s.id) ?? [];
    if (list.length === 0 || !s.teacherId) {
      withoutSchedule += 1;
      continue;
    }
    for (let day = 1; day <= lastDay; day += 1) {
      const date = `${month}-${String(day).padStart(2, "0")}`;
      const wd = weekdayOf(date);
      for (const sch of list) {
        if (sch.weekday !== wd) continue;
        if (date < sch.startDate) continue;
        if (sch.endDate && date > sch.endDate) continue;
        const key = `${s.id}|${date}|${sch.startTime}`;
        if (seen.has(key)) continue;
        seen.add(key);
        toInsert.push({
          studentId: s.id,
          teacherId: s.teacherId,
          date,
          startTime: sch.startTime,
          minutes: sch.minutes || s.sessionMinutes,
          status: "scheduled",
          source: "platform",
        });
      }
    }
  }

  for (let i = 0; i < toInsert.length; i += 200) {
    await db.insert(sessions).values(toInsert.slice(i, i + 200));
  }

  await logAudit({
    actorUserId: user.id,
    actorName: user.name,
    action: "sessions.generate",
    entity: "sessions",
    after: { month, created: toInsert.length, withoutSchedule },
    reason: `توليد حصص ${month}`,
  });

  revalidatePath("/sessions");
  revalidatePath("/dashboard");
  redirect(`/sessions?month=${month}&created=${toInsert.length}&noSchedule=${withoutSchedule}`);
}

/* ==================== تسجيل الحصة + التقرير ==================== */

export async function saveReportAction(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const sessionId = Number(formData.get("sessionId"));
  const attendance = String(formData.get("attendance") ?? "present");
  const reportType = (String(formData.get("reportType") ?? "hifz") === "foundation" ? "foundation" : "hifz") as ReportType;
  const notes = String(formData.get("notes") ?? "").trim();

  const rows = await db.select().from(sessions).where(eq(sessions.id, sessionId)).limit(1);
  const session = rows[0];
  if (!session) redirect("/sessions?err=missing");

  const existing = await db.select().from(sessionReports).where(eq(sessionReports.sessionId, sessionId)).limit(1);
  const hasShared = Boolean(existing[0]?.sharedAt);
  const access = await sessionAccess(user, session, { hasSharedReport: hasShared });
  if (!access.canEdit) {
    redirect(`/sessions/${sessionId}?err=${encodeURIComponent(access.reason ?? "مش مسموح")}`);
  }

  const fields: Record<string, string> = {};
  for (const [k, v] of formData.entries()) {
    if (k.startsWith("f_") && typeof v === "string" && v.trim()) fields[k.slice(2)] = v.trim();
  }

  const statusMap: Record<string, string> = {
    present: "done",
    absent: "absent",
    excused_absent: "excused_absent",
    postponed: "postponed",
  };
  const status = statusMap[attendance] ?? "done";

  if (existing[0]) {
    await db
      .update(sessionReports)
      .set({ attendance, reportType, fields: fields as never, notes: notes || null })
      .where(eq(sessionReports.id, existing[0].id));
  } else {
    await db.insert(sessionReports).values({
      sessionId,
      attendance,
      reportType,
      fields: fields as never,
      notes: notes || null,
      createdByUserId: user.id,
    });
  }

  await db.update(sessions).set({ status }).where(eq(sessions.id, sessionId));

  await logAudit({
    actorUserId: user.id,
    actorName: user.name,
    action: "session.report.save",
    entity: "sessions",
    entityId: sessionId,
    before: existing[0] ? { attendance: existing[0].attendance } : null,
    after: { attendance, reportType, fields },
    reason: "تسجيل حصة وكتابة تقرير",
  });

  revalidatePath(`/sessions/${sessionId}`);
  revalidatePath("/my-sessions");
  revalidatePath("/reports");
  redirect(`/sessions/${sessionId}?saved=1`);
}

/** الضغط على «شارك على واتساب» هو اللي بيحسب الحصة — مش الحفظ */
export async function shareReportAction(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const sessionId = Number(formData.get("sessionId"));
  const rows = await db.select().from(sessions).where(eq(sessions.id, sessionId)).limit(1);
  const session = rows[0];
  if (!session) redirect("/sessions?err=missing");

  const rep = await db.select().from(sessionReports).where(eq(sessionReports.sessionId, sessionId)).limit(1);
  const report = rep[0];
  if (!report) redirect(`/sessions/${sessionId}?err=${encodeURIComponent("اكتب التقرير الأول")}`);

  const access = await sessionAccess(user, session, { hasSharedReport: Boolean(report.sharedAt) });
  if (!access.canEdit) redirect(`/sessions/${sessionId}?err=${encodeURIComponent(access.reason ?? "مش مسموح")}`);

  const now = new Date();
  if (!report.sharedAt) {
    await db
      .update(sessionReports)
      .set({ sharedAt: now, sharedByUserId: user.id })
      .where(eq(sessionReports.id, report.id));
  }
  if (!session.countedAt) {
    await db.update(sessions).set({ countedAt: now }).where(eq(sessions.id, sessionId));
  }

  await logAudit({
    actorUserId: user.id,
    actorName: user.name,
    action: "session.report.share",
    entity: "sessions",
    entityId: sessionId,
    after: { countedAt: now.toISOString() },
    reason: "مشاركة التقرير على واتساب — الحصة اتخصمت واتحسبت",
  });

  const info = await sessionMessage(sessionId);
  revalidatePath(`/sessions/${sessionId}`);
  revalidatePath("/my-sessions");
  revalidatePath("/dashboard");
  revalidatePath("/finance2");

  if (info.waUrl) redirect(info.waUrl);
  redirect(`/sessions/${sessionId}?shared=1&err=${encodeURIComponent("مفيش رقم واتساب لولي الأمر — انسخ التقرير وابعته")}`);
}

/** نص التقرير + لينك واتساب */
export async function sessionMessage(sessionId: number): Promise<{ text: string; waUrl: string | null }> {
  const rows = await db
    .select({
      session: sessions,
      studentName: students.name,
      teacherName: teachers.name,
      parentPhone: parents.phone,
    })
    .from(sessions)
    .leftJoin(students, eq(students.id, sessions.studentId))
    .leftJoin(teachers, eq(teachers.id, sessions.teacherId))
    .leftJoin(parents, eq(parents.id, students.parentId))
    .where(eq(sessions.id, sessionId))
    .limit(1);
  const row = rows[0];
  if (!row) return { text: "", waUrl: null };

  const rep = await db.select().from(sessionReports).where(eq(sessionReports.sessionId, sessionId)).limit(1);
  const report = rep[0];
  const academyName = await getAcademyName();
  const fields = (report?.fields as Record<string, string> | null) ?? {};

  const text = buildReportMessage({
    academyName,
    studentName: row.studentName ?? "—",
    teacherName: row.teacherName ?? "—",
    date: dateLabel(row.session.date),
    minutes: row.session.minutes,
    attendance: report?.attendance ?? "present",
    reportType: ((report?.reportType as ReportType) ?? "hifz") as ReportType,
    fields,
  });

  const phone = waNumber(row.parentPhone);
  const waUrl = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}` : null;
  return { text, waUrl };
}

/* ==================== نقل الحصة ==================== */

export async function moveSessionAction(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const sessionId = Number(formData.get("sessionId"));
  const newDate = String(formData.get("newDate") ?? "").trim();
  const newTime = String(formData.get("newTime") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate) || !/^\d{2}:\d{2}$/.test(newTime)) {
    redirect(`/sessions/${sessionId}?err=${encodeURIComponent("اكتب التاريخ والوقت الجديد")}`);
  }

  const rows = await db.select().from(sessions).where(eq(sessions.id, sessionId)).limit(1);
  const session = rows[0];
  if (!session) redirect("/sessions?err=missing");

  const access = await sessionAccess(user, session);
  if (!access.canEdit) redirect(`/sessions/${sessionId}?err=${encodeURIComponent(access.reason ?? "مش مسموح")}`);

  await db
    .update(sessions)
    .set({ status: "postponed", note: reason || "اتنقلت" })
    .where(eq(sessions.id, sessionId));

  const ins = await db
    .insert(sessions)
    .values({
      studentId: session.studentId,
      teacherId: session.teacherId,
      date: newDate,
      startTime: newTime,
      minutes: session.minutes,
      status: "scheduled",
      source: "platform",
      movedFromId: session.id,
    })
    .returning({ id: sessions.id });

  await logAudit({
    actorUserId: user.id,
    actorName: user.name,
    action: "session.move",
    entity: "sessions",
    entityId: session.id,
    before: { date: session.date, time: session.startTime },
    after: { date: newDate, time: newTime, newSessionId: ins[0].id },
    reason: reason || "نقل حصة",
  });

  revalidatePath("/sessions");
  revalidatePath("/my-sessions");
  redirect(`/sessions/${ins[0].id}?moved=1`);
}

/* ==================== إلغاء/إرجاع ==================== */

export async function cancelSessionAction(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user || user.role !== "manager") redirect("/dashboard");
  const sessionId = Number(formData.get("sessionId"));
  await db.update(sessions).set({ status: "cancelled" }).where(eq(sessions.id, sessionId));
  await logAudit({
    actorUserId: user.id,
    actorName: user.name,
    action: "session.cancel",
    entity: "sessions",
    entityId: sessionId,
    reason: "إلغاء حصة",
  });
  revalidatePath("/sessions");
  redirect(`/sessions/${sessionId}`);
}

export async function undoShareAction(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user || user.role !== "manager") redirect("/dashboard");
  const sessionId = Number(formData.get("sessionId"));
  await db.update(sessions).set({ countedAt: null }).where(eq(sessions.id, sessionId));
  await db.update(sessionReports).set({ sharedAt: null }).where(eq(sessionReports.sessionId, sessionId));
  await logAudit({
    actorUserId: user.id,
    actorName: user.name,
    action: "session.share.undo",
    entity: "sessions",
    entityId: sessionId,
    reason: "إلغاء احتساب حصة (مدير)",
  });
  revalidatePath(`/sessions/${sessionId}`);
  revalidatePath("/finance2");
  redirect(`/sessions/${sessionId}?undone=1`);
}
