"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: string;
  ready: boolean;
};

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  items,
  user,
  academyName,
  phaseLabel,
  logoutAction,
  children,
}: {
  items: NavItem[];
  user: { name: string; role: string };
  academyName: string;
  phaseLabel: string;
  logoutAction: () => Promise<void>;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const readyItems = items.filter((i) => i.ready);
  const laterItems = items.filter((i) => !i.ready);

  const roleLabel =
    user.role === "manager" ? "مدير" : user.role === "supervisor" ? "مشرف" : user.role === "teacher" ? "معلم" : "ولي أمر";

  return (
    <div className="min-h-screen pb-24 md:pb-0">
      {/* شريط علوي */}
      <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand text-lg font-bold text-white">
              أ
            </span>
            <div>
              <p className="font-display text-base font-bold leading-tight text-brand">{academyName}</p>
              <p className="text-xs text-ink-3">{phaseLabel}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden rounded-xl bg-paper-2 px-3 py-2 text-xs font-bold text-ink-2 sm:inline">
              {user.name} · {roleLabel}
            </span>
            <form action={logoutAction}>
              <button type="submit" className="btn btn-ghost !min-h-10 !px-3 !text-sm">
                خروج
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1400px] gap-6 px-4 py-6">
        {/* شريط جانبي يمين في الكمبيوتر */}
        <aside className="hidden w-60 shrink-0 md:block">
          <nav className="card sticky top-24 p-3">
            <ul className="space-y-1">
              {readyItems.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      className={`flex items-center gap-3 rounded-xl px-3 py-3 text-[15px] font-bold transition ${
                        active ? "bg-brand text-white" : "text-ink-2 hover:bg-paper-2"
                      }`}
                    >
                      <span aria-hidden>{item.icon}</span>
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
            {laterItems.length > 0 ? (
              <div className="mt-4 border-t border-line pt-3">
                <p className="mb-2 px-3 text-xs font-bold text-ink-3">جاي في مراحل جاية</p>
                <ul className="space-y-1">
                  {laterItems.map((item) => (
                    <li
                      key={item.key}
                      className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-ink-3"
                      title="هتتفتح بعد موافقتك على المرحلة التالية"
                    >
                      <span aria-hidden>{item.icon}</span>
                      {item.label}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </nav>
        </aside>

        <main className="min-w-0 flex-1">{children}</main>
      </div>

      {/* شريط سفلي بأزرار كبيرة في الموبايل */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-line bg-white/97 backdrop-blur md:hidden">
        <ul className="flex overflow-x-auto px-2 py-2">
          {readyItems.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.key} className="shrink-0">
                <Link
                  href={item.href}
                  className={`mx-1 flex min-w-[76px] flex-col items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold ${
                    active ? "bg-brand text-white" : "text-ink-2"
                  }`}
                >
                  <span className="text-lg" aria-hidden>
                    {item.icon}
                  </span>
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
