import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { logout } from "@/actions/auth";
import { getSessionUser } from "@/lib/auth";
import { PAGES } from "@/lib/nav";
import { AppShell, type NavItem } from "@/components/AppShell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const rows = await db.select().from(settings).where(eq(settings.key, "academy")).limit(1);
  const phaseRows = await db.select().from(settings).where(eq(settings.key, "phase")).limit(1);
  const academyName = (rows[0]?.value as { name?: string } | undefined)?.name ?? "أكاديمية أثر";
  const phaseLabel =
    (phaseRows[0]?.value as { label?: string } | undefined)?.label ?? "المرحلة 0 — الأساس";

  const items: NavItem[] = PAGES.map((p) => ({
    key: p.key,
    label: p.label,
    href: p.href,
    icon: p.icon,
    ready: ["dashboard", "students", "teachers", "import", "backup", "log", "settings"].includes(p.key),
  }));

  return (
    <AppShell
      items={items}
      user={{ name: user.name, role: user.role }}
      academyName={academyName}
      phaseLabel={phaseLabel}
      logoutAction={logout}
    >
      {children}
    </AppShell>
  );
}
