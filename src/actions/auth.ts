"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { logAudit } from "@/lib/audit";
import {
  createSession,
  destroySession,
  findUserByLogin,
  getSessionUser,
  hasAnyUser,
  hashPassword,
  verifyPassword,
} from "@/lib/auth";

export type AuthState = { error?: string; ok?: boolean };

function isSetupKeyValid(input: string): boolean {
  const expected = process.env.SETUP_KEY;
  if (!expected) return true; // مفيش مفتاح متظبط → مسموح مرة واحدة بس لأن مفيش أي حساب
  return input.trim() === expected.trim();
}

/** أول تشغيل: إنشاء حساب المدير */
export async function setupManager(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const setupKey = String(formData.get("setupKey") ?? "");

  if (!name || name.length < 3) return { error: "اكتب الاسم (٣ حروف على الأقل)" };
  if (!email && !phone) return { error: "لازم إيميل أو رقم موبايل للدخول" };
  if (password.length < 8) return { error: "الباسورد لازم ٨ حروف على الأقل" };
  if (password !== confirm) return { error: "الباسورد والتأكيد مش زي بعض" };
  if (!isSetupKeyValid(setupKey)) return { error: "مفتاح التشغيل الأول غير صحيح" };

  if (await hasAnyUser()) {
    return { error: "فيه حسابات بالفعل — مفيش حاجة تتعمل من شاشة التشغيل الأول" };
  }

  const inserted = await db
    .insert(users)
    .values({
      role: "manager",
      name,
      email: email || null,
      phone: phone || null,
      passwordHash: hashPassword(password),
      status: "active",
    })
    .returning({ id: users.id });

  await logAudit({
    actorUserId: inserted[0].id,
    actorName: name,
    action: "user.create",
    entity: "users",
    entityId: inserted[0].id,
    after: { role: "manager", name },
    reason: "التشغيل الأول — إنشاء حساب المدير",
  });

  await createSession(inserted[0].id, "manager");
  redirect("/dashboard");
}

/** الدخول */
export async function login(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const loginId = String(formData.get("login") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!loginId || !password) return { error: "اكتب الإيميل أو الموبايل والباسورد" };

  const user = await findUserByLogin(loginId);
  if (!user) return { error: "مفيش حساب بالبيانات دي" };
  if (user.status !== "active") return { error: "الحساب موقوف — كلّم المدير" };
  if (!verifyPassword(password, user.passwordHash)) return { error: "الباسورد مش صح" };

  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await logAudit({
    actorUserId: user.id,
    actorName: user.name,
    action: "auth.login",
    entity: "users",
    entityId: user.id,
  });

  await createSession(user.id, user.role);
  redirect("/dashboard");
}

export async function logout(): Promise<void> {
  const user = await getSessionUser();
  if (user) {
    await logAudit({
      actorUserId: user.id,
      actorName: user.name,
      action: "auth.logout",
      entity: "users",
      entityId: user.id,
    });
  }
  await destroySession();
  redirect("/login");
}
