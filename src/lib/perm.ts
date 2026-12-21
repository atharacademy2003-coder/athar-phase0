import { eq } from "drizzle-orm";
import { db } from "@/db";
import { rolePermissions } from "@/db/schema";
import { PAGES, type PageKey } from "@/lib/nav";
import type { SessionUser } from "@/lib/auth";

export type Perm = { view: boolean; edit: boolean };

/** الصلاحيات: المدير كل حاجة، المشرف اللي اتحددله بس، المعلم شاشاته، ولي الأمر شاشته */
export async function permissionsFor(user: SessionUser): Promise<Record<string, Perm>> {
  const map: Record<string, Perm> = {};
  if (user.role === "manager") {
    for (const p of PAGES) map[p.key] = { view: true, edit: true };
    return map;
  }
  if (user.role === "supervisor") {
    const rows = await db.select().from(rolePermissions).where(eq(rolePermissions.userId, user.id));
    for (const r of rows) {
      if (r.canView || r.canEdit) map[r.pageKey] = { view: r.canView || r.canEdit, edit: r.canEdit };
    }
    return map;
  }
  if (user.role === "teacher") {
    map.mysessions = { view: true, edit: true };
    map.dashboard = { view: true, edit: false };
    return map;
  }
  if (user.role === "parent") {
    map.mysessions = { view: true, edit: false };
    return map;
  }
  return map;
}

export function can(perms: Record<string, Perm>, key: PageKey, action: "view" | "edit" = "view"): boolean {
  const p = perms[key];
  if (!p) return false;
  return action === "view" ? p.view : p.edit;
}

/** الحارس اللي بيتنادى في أول كل صفحة إدارة */
export async function requirePage(user: SessionUser, key: PageKey): Promise<void> {
  if (user.role === "manager") return;
  const perms = await permissionsFor(user);
  if (!can(perms, key, "view")) throw new Error("FORBIDDEN");
}
