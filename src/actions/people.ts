"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
 packageCounters,
 packagePayments,
 packages,
 parents,
 studentSchedules,
 students,
 teacherMonthlyRates,
 teachers,
 users,
} from "@/db/schema";
import { logAudit } from "@/lib/audit";
import { getSessionUser, hashPassword, generatePassword } from "@/lib/auth";
import { toNum } from "@/lib/format";

async function manager() {
 const user = await getSessionUser();
 if (!user || user.role !== "manager") redirect("/dashboard");
 return user;
}

/* ==================== الطلاب ==================== */

export async function createStudentAction(formData: FormData): Promise<void> {
 const user = await manager();
 const name = String(formData.get("name") ?? "").trim();
 const teacherId = Number(formData.get("teacherId") ?? 0) || null;
 const minutes = Number(formData.get("minutes") ?? 45) || 45;
 const paymentMode = String(formData.get("paymentMode") ?? "prepaid");
 const parentName = String(formData.get("parentName") ?? "").trim();
 const parentPhone = String(formData.get("parentPhone") ?? "").trim();
 const timezone = String(formData.get("timezone") ?? "Africa/Cairo");
 const month = String(formData.get("month") ?? "").trim();
 const sessionsCount = Number(formData.get("sessionsCount") ?? 0) || 0;
 const price = toNum(formData.get("price"));

 if (!name) redirect("/students?err=" + encodeURIComponent("اكتب اسم الطالب"));

 let parentId: number | null = null;
 if (parentName || parentPhone) {
 const ins = await db.insert(parents).values({ name: parentName || "ولي أمر", phone: parentPhone || null }).returning({ id: parents.id });
 parentId = ins[0].id;
 }

 const ins = await db
 .insert(students)
 .values({
 name,
 teacherId,
 parentId,
 sessionMinutes: minutes,
 paymentMode,
 timezone,
 status: "active",
 })
 .returning({ id: students.id });

 if (/^\d{4}-\d{2}$/.test(month) && sessionsCount > 0) {
 const pkg = await db
 .insert(packages)
 .values({ studentId: ins[0].id, month, sessionsCount, price: String(price), status: "open", paymentStatus: paymentMode })
 .returning({ id: packages.id });
 await db.insert(packageCounters).values({ packageId: pkg[0].id, carriedIn: 0, consumed: 0 });
 }

 await logAudit({
 actorUserId: user.id,
 actorName: user.name,
 action: "student.create",
 entity: "students",
 entityId: ins[0].id,
 after: { name, teacherId, minutes, paymentMode },
 reason: "إضافة طالب",
 });

 revalidatePath("/students");
 redirect(`/students/${ins[0].id}`);
}

export async function updateStudentAction(formData: FormData): Promise<void> {
 const user = await manager();
 const id = Number(formData.get("studentId"));
 const before = (await db.select().from(students).where(eq(students.id, id)).limit(1))[0];
 if (!before) redirect("/students");

 const patch = {
 name: String(formData.get("name") ?? before.name).trim() || before.name,
 teacherId: Number(formData.get("teacherId") ?? 0) || null,
 sessionMinutes: Number(formData.get("minutes") ?? before.sessionMinutes) || before.sessionMinutes,
 paymentMode: String(formData.get("paymentMode") ?? before.paymentMode),
 status: String(formData.get("status") ?? before.status),
 timezone: String(formData.get("timezone") ?? before.timezone),
 notes: String(formData.get("notes") ?? "").trim() || null,
 };

 await db.update(students).set(patch).where(eq(students.id, id));
 await logAudit({
 actorUserId: user.id,
 actorName: user.name,
 action: "student.update",
 entity: "students",
 entityId: id,
 before,
 after: patch,
 reason: "تعديل بيانات طالب",
 });

 revalidatePath(`/students/${id}`);
 redirect(`/students/${id}?saved=1`);
}

export async function addScheduleAction(formData: FormData): Promise<void> {
 const user = await manager();
 const studentId = Number(formData.get("studentId"));
 const weekdays = formData.getAll("weekday").map((v) => Number(v)).filter((n) => n >= 0 && n<= 6);
 const startTime = String(formData.get("startTime") ?? "").trim();
 const minutes = Number(formData.get("minutes") ?? 0) || 45;
 const startDate = String(formData.get("startDate") ?? "").trim();

 if (weekdays.length === 0 || !/^\d{2}:\d{2}$/.test(startTime) || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
 redirect(`/students/${studentId}?err=` + encodeURIComponent("اختار اليوم والوقت وتاريخ البداية"));
 }

 // المواعيد القديمة بتتقفل في اليوم اللي قبل البداية الجديدة
 const prev = new Date(startDate);
 prev.setUTCDate(prev.getUTCDate() - 1);
 await db
 .update(studentSchedules)
 .set({ endDate: prev.toISOString().slice(0, 10) })
 .where(and(eq(studentSchedules.studentId, studentId), isNull(studentSchedules.endDate)));

 for (const wd of weekdays) {
 await db.insert(studentSchedules).values({ studentId, weekday: wd, startTime, minutes, startDate });
 }

 await logAudit({
 actorUserId: user.id,
 actorName: user.name,
 action: "student.schedule",
 entity: "students",
 entityId: studentId,
 after: { weekdays, startTime, minutes, startDate },
 reason: "تعديل مواعيد الطالب",
 });

 revalidatePath(`/students/${studentId}`);
 redirect(`/students/${studentId}?saved=1`);
}

export async function savePackageAction(formData: FormData): Promise<void> {
 const user = await manager();
 const studentId = Number(formData.get("studentId"));
 const packageId = Number(formData.get("packageId") ?? 0);
 const month = String(formData.get("month") ?? "").trim();
 const sessionsCount = Number(formData.get("sessionsCount") ?? 0) || 0;
 const carriedIn = Number(formData.get("carriedIn") ?? 0) || 0;
 const price = toNum(formData.get("price"));

 if (!/^\d{4}-\d{2}$/.test(month)) redirect(`/students/${studentId}?err=` + encodeURIComponent("اختار الشهر"));

 if (packageId) {
 const before = (await db.select().from(packages).where(eq(packages.id, packageId)).limit(1))[0];
 await db.update(packages).set({ sessionsCount, price: String(price) }).where(eq(packages.id, packageId));
 await db.update(packageCounters).set({ carriedIn }).where(eq(packageCounters.packageId, packageId));
 await logAudit({
 actorUserId: user.id,
 actorName: user.name,
 action: "package.update",
 entity: "packages",
 entityId: packageId,
 before: before ? { sessionsCount: before.sessionsCount, price: before.price } : null,
 after: { sessionsCount, carriedIn, price },
 reason: "تعديل باقة",
 });
 } else {
 const pkg = await db
 .insert(packages)
 .values({ studentId, month, sessionsCount, price: String(price), status: "open", paymentStatus: "postpaid" })
 .returning({ id: packages.id });
 await db.insert(packageCounters).values({ packageId: pkg[0].id, carriedIn, consumed: 0 });
 await logAudit({
 actorUserId: user.id,
 actorName: user.name,
 action: "package.create",
 entity: "packages",
 entityId: pkg[0].id,
 after: { month, sessionsCount, carriedIn, price },
 reason: "إضافة باقة",
 });
 }

 revalidatePath(`/students/${studentId}`);
 redirect(`/students/${studentId}?saved=1`);
}

/* ==================== المعلمون ==================== */

export async function createTeacherAction(formData: FormData): Promise<void> {
 const user = await manager();
 const name = String(formData.get("name") ?? "").trim();
 const month = String(formData.get("month") ?? "").trim();
 const rate = toNum(formData.get("rate"));
 const zoomUrl = String(formData.get("zoomUrl") ?? "").trim() || null;
 const meetUrl = String(formData.get("meetUrl") ?? "").trim() || null;
 if (!name) redirect("/teachers?err=" + encodeURIComponent("اكتب اسم المعلم"));

 const ins = await db
 .insert(teachers)
 .values({ name, zoomUrl, meetUrl, status: "active" })
 .returning({ id: teachers.id });

 if (/^\d{4}-\d{2}$/.test(month)) {
 await db.insert(teacherMonthlyRates).values({ teacherId: ins[0].id, month, hourlyRate: String(rate) });
 }

 await logAudit({
 actorUserId: user.id,
 actorName: user.name,
 action: "teacher.create",
 entity: "teachers",
 entityId: ins[0].id,
 after: { name, rate, month },
 reason: "إضافة معلم",
 });

 revalidatePath("/teachers");
 redirect(`/teachers/${ins[0].id}`);
}

export async function updateTeacherAction(formData: FormData): Promise<void> {
 const user = await manager();
 const id = Number(formData.get("teacherId"));
 const before = (await db.select().from(teachers).where(eq(teachers.id, id)).limit(1))[0];
 if (!before) redirect("/teachers");

 const patch = {
 name: String(formData.get("name") ?? before.name).trim() || before.name,
 zoomUrl: String(formData.get("zoomUrl") ?? "").trim() || null,
 meetUrl: String(formData.get("meetUrl") ?? "").trim() || null,
 status: String(formData.get("status") ?? before.status),
 };
 await db.update(teachers).set(patch).where(eq(teachers.id, id));

 const month = String(formData.get("month") ?? "").trim();
 const rate = toNum(formData.get("rate"));
 if (/^\d{4}-\d{2}$/.test(month)) {
 const existing = await db
 .select()
 .from(teacherMonthlyRates)
 .where(and(eq(teacherMonthlyRates.teacherId, id), eq(teacherMonthlyRates.month, month)))
 .limit(1);
 if (existing[0]) {
 await db.update(teacherMonthlyRates).set({ hourlyRate: String(rate) }).where(eq(teacherMonthlyRates.id, existing[0].id));
 } else {
 await db.insert(teacherMonthlyRates).values({ teacherId: id, month, hourlyRate: String(rate) });
 }
 }

 await logAudit({
 actorUserId: user.id,
 actorName: user.name,
 action: "teacher.update",
 entity: "teachers",
 entityId: id,
 before,
 after: { ...patch, rate, month },
 reason: "تعديل معلم",
 });

 revalidatePath(`/teachers/${id}`);
 redirect(`/teachers/${id}?saved=1`);
}

/** إنشاء حساب دخول للمعلم — الباسورد بيتعرض مرة واحدة للمدير */
export async function createTeacherLoginAction(formData: FormData): Promise<void> {
  const user = await manager();
  const teacherId = Number(formData.get("teacherId"));
  const typed = String(formData.get("email") ?? "").trim().toLowerCase();
  const teacher = (await db.select().from(teachers).where(eq(teachers.id, teacherId)).limit(1))[0];
  if (!teacher) redirect("/teachers");

  const email = typed || `teacher${teacherId}@athar.example`;
  if (typed && !typed.includes("@")) redirect(`/teachers/${teacherId}?err=` + encodeURIComponent("الإيميل مش صحيح"));

  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing[0]) redirect(`/teachers/${teacherId}?err=` + encodeURIComponent("الإيميل ده مستخدم بالفعل"));

  const password = generatePassword(10);
  const ins = await db
    .insert(users)
    .values({ role: "teacher", name: teacher.name, email, passwordHash: hashPassword(password), status: "active" })
    .returning({ id: users.id });

  await db.update(teachers).set({ userId: ins[0].id }).where(eq(teachers.id, teacherId));

  await logAudit({
    actorUserId: user.id,
    actorName: user.name,
    action: "user.create",
    entity: "users",
    entityId: ins[0].id,
    after: { role: "teacher", email, teacherId, generated: !typed },
    reason: "إنشاء حساب دخول معلم",
  });

  revalidatePath(`/teachers/${teacherId}`);
  redirect(`/teachers/${teacherId}?login=${encodeURIComponent(email)}&pw=${encodeURIComponent(password)}`);
}

/** تغيير إيميل دخول المعلم — البيانات والحصص بتفضل زي ما هي */
export async function updateTeacherEmailAction(formData: FormData): Promise<void> {
  const user = await manager();
  const teacherId = Number(formData.get("teacherId"));
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email.includes("@")) redirect(`/teachers/${teacherId}?err=` + encodeURIComponent("اكتب إيميل صحيح"));

  const teacher = (await db.select().from(teachers).where(eq(teachers.id, teacherId)).limit(1))[0];
  if (!teacher?.userId) redirect(`/teachers/${teacherId}?err=` + encodeURIComponent("المعلم مالوش حساب"));

  const clash = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (clash[0] && clash[0].id !== teacher.userId) {
    redirect(`/teachers/${teacherId}?err=` + encodeURIComponent("الإيميل ده مستخدم بالفعل"));
  }

  await db.update(users).set({ email }).where(eq(users.id, teacher.userId));
  await logAudit({
    actorUserId: user.id,
    actorName: user.name,
    action: "user.email.update",
    entity: "users",
    entityId: teacher.userId,
    after: { email },
    reason: "تغيير إيميل دخول المعلم",
  });

  revalidatePath(`/teachers/${teacherId}`);
  redirect(`/teachers/${teacherId}?saved=1`);
}
