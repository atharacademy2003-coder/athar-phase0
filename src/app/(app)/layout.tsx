import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { logout } from "@/actions/auth";
import { getSessionUser } from "@/lib/auth";
import { PAGES, BUILT } from "@/lib/nav";
import { can, permissionsFor } from "@/lib/perm";
import { ROLE_LABEL } from "@/lib/format";
import { AppShell, type NavItem } from "@/components/AppShell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const rows = await db.select().from(settings).where(eq(settings.key, "academy")).limit(1);
  const academyName = (rows[0]?.value as { name?: string } | undefined)?.name ?? "أكاديمية أثر";

  const perms = await permissionsFor(user);
  const items: NavItem[] = PAGES.filter((p) => BUILT.includes(p.key) && can(perms, p.key, "view"))
    .filter((p) => p.key !== "mysessions" || user.role === "teacher")
    .map((p) => ({
    key: p.key,
    label: p.label,
    href: p.href,
    icon: p.icon,
    group: p.group,
    primary: Boolean(p.primary) || (user.role === "teacher" && p.key === "mysessions"),
  }));

  return (
    <AppShell
      items={items}
      user={{ name: user.name }}
      academyName={academyName}
      roleLabel={ROLE_LABEL[user.role] ?? user.role}
      logoutAction={logout}
    >
      {children}
    </AppShell>
  );
}
