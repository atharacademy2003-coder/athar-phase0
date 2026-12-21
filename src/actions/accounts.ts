"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { rolePermissions, users } from "@/db/schema";
import { logAudit } from "@/lib/audit";
import { getSessionUser, hashPassword, generatePassword } from "@/lib/auth";
import { PAGES } from "@/lib/nav";

async function manager() {
  const user = await getSessionUser();
  if (!user || user.role !== "manager") redirect("/dashboard");
  return user;
}

export async function createSupervisorAction(formData: FormData): Promise<void> {
  const actor = await manager();
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!name || !email.includes("@")) redirect("/accounts?err=" + encodeURIComponent("اكتب الاسم والإيميل"));

  const clash = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (clash[0]) redirect("/accounts?err=" + encodeURIComponent("الإيميل ده مستخدم بالفعل"));

  const password = generatePassword(10);
  const ins = await db
    .insert(users)
    .values({ role: "supervisor", name, email, passwordHash: hashPassword(password), status: "active" })
    .returning({ id: users.id });

  for (const p of PAGES.filter((x) => x.defaultForSupervisor)) {
    await db.insert(rolePermissions).values({ userId: ins[0].id, pageKey: p.key, canView: true, canEdit: false });
  }

  await logAudit({
    actorUserId: actor.id,
    actorName: actor.name,
    action: "user.create",
    entity: "users",
    entityId: ins[0].id,
    after: { role: "supervisor", email },
    reason: "إنشاء حساب مشرف",
  });

  revalidatePath("/accounts");
  redirect(`/accounts?login=${encodeURIComponent(email)}&pw=${encodeURIComponent(password)}`);
}

export async function savePermissionsAction(formData: FormData): Promise<void> {
  const actor = await manager();
  const userId = Number(formData.get("userId"));
  const target = (await db.select().from(users).where(eq(users.id, userId)).limit(1))[0];
  if (!target) redirect("/accounts");

  const before = await db.select().from(rolePermissions).where(eq(rolePermissions.userId, userId));
  await db.delete(rolePermissions).where(eq(rolePermissions.userId, userId));

  for (const p of PAGES) {
    const view = formData.get(`view_${p.key}`) === "on";
    const edit = formData.get(`edit_${p.key}`) === "on";
    if (!view && !edit) continue;
    await db.insert(rolePermissions).values({ userId, pageKey: p.key, canView: view || edit, canEdit: edit });
  }

  await logAudit({
    actorUserId: actor.id,
    actorName: actor.name,
    action: "permissions.update",
    entity: "users",
    entityId: userId,
    before,
    after: "saved",
    reason: "تعديل صلاحيات مشرف",
  });

  revalidatePath("/accounts");
  redirect("/accounts?saved=1");
}

export async function setUserStatusAction(formData: FormData): Promise<void> {
  const actor = await manager();
  const userId = Number(formData.get("userId"));
  const status = String(formData.get("status") ?? "active");
  const target = (await db.select().from(users).where(eq(users.id, userId)).limit(1))[0];
  if (!target || target.role === "manager") redirect("/accounts");

  await db.update(users).set({ status }).where(eq(users.id, userId));
  await logAudit({
    actorUserId: actor.id,
    actorName: actor.name,
    action: "user.status",
    entity: "users",
    entityId: userId,
    before: { status: target.status },
    after: { status },
    reason: "تغيير حالة حساب",
  });
  revalidatePath("/accounts");
  redirect("/accounts?saved=1");
}

export async function resetUserPasswordAction(formData: FormData): Promise<void> {
  const actor = await manager();
  const userId = Number(formData.get("userId"));
  const target = (await db.select().from(users).where(eq(users.id, userId)).limit(1))[0];
  if (!target || target.role === "manager") redirect("/accounts");

  const password = generatePassword(10);
  await db.update(users).set({ passwordHash: hashPassword(password) }).where(eq(users.id, userId));
  await logAudit({
    actorUserId: actor.id,
    actorName: actor.name,
    action: "user.password.reset",
    entity: "users",
    entityId: userId,
    reason: "إعادة تعيين باسورد",
  });
  revalidatePath("/accounts");
  redirect(`/accounts?login=${encodeURIComponent(target.email ?? target.name)}&pw=${encodeURIComponent(password)}`);
}
