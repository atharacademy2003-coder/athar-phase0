import { eq, like, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  packageCounters,
  packagePayments,
  packages,
  sessions,
  settings,
  students,
  teacherMonthlyRates,
  teachers,
  trialSessions,
  notifications,
} from "@/db/schema";
import { logAudit } from "@/lib/audit";
import { addDays, currentMonthEgypt, todayEgypt, weekdayOf } from "@/lib/format";

/**
 * النسخة التجريبية.
 * كل الأسماء هنا وهمية بالكامل وواضحة بلاحقة «نموذجي/نموذجية» —
 * ولا اسم ولا رقم ولا ميعاد من داتا الأكاديمية الحقيقية.
 * كل سجل عليه isDemo = true عشان يقدر يتشال كله بضغطة واحدة.
 */

const DEMO_TEACHERS = [
  { name: "سعاد نموذجية", rate: 70, scope: "girls" },
  { name: "كريم نموذجي", rate: 80, scope: "boys" },
  { name: "نور نموذجية", rate: 70, scope: "girls" },
  { name: "طارق نموذجي", rate: 80, scope: "all" },
];

const DEMO_STUDENTS = [
  { teacher: 0, name: "أحمد نموذجي", minutes: 30, rate: 80, carried: 1, monthly: 8, schedule: "الأحد - الثلاثاء 4", price: 900, pay: "prepaid" },
  { teacher: 0, name: "ليان نموذجية", minutes: 45, rate: 70, carried: 0, monthly: 8, schedule: "السبت - الأربعاء 5.30", price: 1000, pay: "postpaid" },
  { teacher: 0, name: "سلمى نموذجية", minutes: 30, rate: 70, carried: 2, monthly: 12, schedule: "الاثنين - الخميس 3", price: 1200, pay: "prepaid" },
  { teacher: 1, name: "يوسف نموذجي", minutes: 60, rate: 80, carried: 0, monthly: 8, schedule: "الأحد - الأربعاء 6", price: 1100, pay: "postpaid" },
  { teacher: 1, name: "زياد نموذجي", minutes: 30, rate: 80, carried: 3, monthly: 4, schedule: "الثلاثاء 3.30", price: 600, pay: "postpaid" },
  { teacher: 1, name: "باسل نموذجي", minutes: 45, rate: 80, carried: 0, monthly: 12, schedule: "الأحد - الثلاثاء - الخميس 7", price: 1500, pay: "prepaid" },
  { teacher: 2, name: "ريم نموذجية", minutes: 30, rate: 70, carried: 1, monthly: 8, schedule: "السبت - الأربعاء 4", price: 900, pay: "postpaid" },
  { teacher: 2, name: "دانا نموذجية", minutes: 45, rate: 70, carried: 0, monthly: 8, schedule: "الأحد - الاثنين 6.30", price: 1000, pay: "prepaid" },
  { teacher: 3, name: "عمر نموذجي", minutes: 30, rate: 80, carried: 0, monthly: 4, schedule: "الخميس 5", price: 600, pay: "postpaid" },
  { teacher: 3, name: "جنى نموذجية", minutes: 45, rate: 80, carried: 2, monthly: 8, schedule: "السبت - الثلاثاء 5", price: 1000, pay: "late" },
];

const DEFAULT_SETTINGS = [
  { key: "academy", value: { name: "أكاديمية أثر", tagline: "منصة تعليم القرآن أونلاين" } },
  { key: "rules", value: { recordWindowHours: 6, closeAfterDays: 1, currency: "EGP" } },
  { key: "phase", value: { current: 0, label: "المرحلة 0 — الأساس والباك أب والاستيراد" } },
];

export async function ensureDefaultSettings(): Promise<void> {
  for (const row of DEFAULT_SETTINGS) {
    await db.insert(settings).values({ key: row.key, value: row.value }).onConflictDoNothing();
  }
}

export async function seedDemo(actorName?: string | null): Promise<{
  teachers: number;
  students: number;
  packages: number;
  sessions: number;
}> {
  const month = currentMonthEgypt();
  const today = todayEgypt();

  const teacherIds: number[] = [];
  for (const t of DEMO_TEACHERS) {
    const inserted = await db
      .insert(teachers)
      .values({ name: t.name, scope: t.scope, isDemo: true, status: "active" })
      .returning({ id: teachers.id });
    const id = inserted[0].id;
    teacherIds.push(id);
    await db.insert(teacherMonthlyRates).values({ teacherId: id, month, hourlyRate: String(t.rate) });
  }

  let studentCount = 0;
  let packageCount = 0;
  let sessionCount = 0;
  const studentIds: number[] = [];
  const studentPlan: (typeof DEMO_STUDENTS) = [];

  for (const s of DEMO_STUDENTS) {
    const teacherId = teacherIds[s.teacher];
    const inserted = await db
      .insert(students)
      .values({
        teacherId,
        name: s.name,
        scheduleText: s.schedule,
        sessionMinutes: s.minutes,
        hourlyRate: String(s.rate),
        status: "active",
        isDemo: true,
      })
      .returning({ id: students.id });
    const studentId = inserted[0].id;
    studentIds.push(studentId);
    studentPlan.push(s);
    studentCount += 1;

    const pkg = await db
      .insert(packages)
      .values({
        studentId,
        month,
        sessionsCount: s.monthly,
        price: String(s.price),
        status: "open",
        paymentStatus: s.pay,
        isDemo: true,
      })
      .returning({ id: packages.id });
    const pkgId = pkg[0].id;
    packageCount += 1;

    await db.insert(packageCounters).values({ packageId: pkgId, carriedIn: s.carried, consumed: 0 });

    if (s.pay === "prepaid") {
      await db.insert(packagePayments).values({
        packageId: pkgId,
        studentId,
        amount: String(s.price),
        method: "vodafone",
        paidAt: today,
        note: "دفعة مقدم — نسخة تجريبية",
        isDemo: true,
      });
    }
  }

  // حصص اليوم: واحدة تمت ومحتسبة، واحدة تمت غير محتسبة، غياب بعذر، غياب بدون عذر، مجدولة
  const statuses = ["done", "done", "excused_absent", "absent", "scheduled", "done"] as const;
  const times = ["10:00", "11:30", "13:00", "16:00", "18:30", "20:00"];

  for (let i = 0; i < statuses.length; i += 1) {
    const idx = i % studentIds.length;
    const s = studentPlan[idx];
    const counted = statuses[i] === "done" && i % 2 === 0;
    await db.insert(sessions).values({
      studentId: studentIds[idx],
      teacherId: teacherIds[s.teacher],
      date: today,
      startTime: times[i],
      minutes: s.minutes,
      status: statuses[i],
      source: "demo",
      countedAt: counted ? new Date() : null,
      isDemo: true,
    });
    sessionCount += 1;
  }

  // حصص مجدولة لباقي الأسبوع
  const todayWeekday = weekdayOf(today);
  for (let d = 1; d <= 5; d += 1) {
    const date = addDays(today, d);
    const idx = d % studentIds.length;
    const s = studentPlan[idx];
    await db.insert(sessions).values({
      studentId: studentIds[idx],
      teacherId: teacherIds[s.teacher],
      date,
      startTime: "17:00",
      minutes: s.minutes,
      status: "scheduled",
      source: "demo",
      isDemo: true,
    });
    sessionCount += 1;
  }

  // حصة تجريبية — بتتسجل في «هدية» وما بتخصمش من الباقة
  await db.insert(trialSessions).values({
    studentName: "مرتجى نموذجي",
    teacherId: teacherIds[1],
    minutes: 30,
    amount: "40",
    date: today,
    isDemo: true,
  });

  await db.insert(notifications).values([
    {
      audienceRole: "manager",
      title: "النسخة التجريبية جاهزة",
      body: "داتا تجريبية بأسماء وهمية — تقدر تشيلها كلها من صفحة النسخة التجريبية في أي وقت.",
      level: "info",
      isDemo: true,
    },
    {
      audienceRole: "manager",
      title: "فيه باقة حالتها «متأخر»",
      body: "باقة طالب في النسخة التجريبية حالتها متأخر لاختبار شاشة «مين المفروض يدفع».",
      level: "warning",
      isDemo: true,
    },
  ]);

  await logAudit({
    actorName: actorName ?? "النسخة التجريبية",
    action: "demo.seed",
    entity: "system",
    after: { teachers: teacherIds.length, students: studentCount, packages: packageCount, sessions: sessionCount },
    reason: "إدخال نسخة تجريبية بأسماء وهمية",
  });

  return { teachers: teacherIds.length, students: studentCount, packages: packageCount, sessions: sessionCount };
}

/** تشيل النسخة التجريبية كلها — ما يلمسش أي داتا حقيقية (isDemo = false) */
export async function wipeDemo(actorUserId?: number | null, actorName?: string | null): Promise<void> {
  await db.delete(notifications).where(eq(notifications.isDemo, true));
  await db.delete(trialSessions).where(eq(trialSessions.isDemo, true));
  await db.delete(sessions).where(eq(sessions.isDemo, true));
  await db.delete(packagePayments).where(eq(packagePayments.isDemo, true));
  // العدّادات المرتبطة بباقات تجريبية
  await db.execute(sql`
    delete from package_counters
    where package_id in (select id from packages where is_demo = true)
  `);
  await db.delete(packages).where(eq(packages.isDemo, true));
  await db.delete(students).where(
    or(eq(students.isDemo, true), like(students.name, "%نموذج%")),
  );
  await db.execute(sql`
    delete from teacher_monthly_rates
    where teacher_id in (select id from teachers where is_demo = true)
  `);
  await db.delete(teachers).where(
    or(eq(teachers.isDemo, true), like(teachers.name, "%نموذج%")),
  );

  await logAudit({
    actorUserId: actorUserId ?? null,
    actorName: actorName ?? null,
    action: "demo.wipe",
    entity: "system",
    reason: "تشيل النسخة التجريبية",
  });
}
