"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: string;
  group: string;
  primary: boolean;
};

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  items,
  user,
  academyName,
  roleLabel,
  logoutAction,
  children,
}: {
  items: NavItem[];
  user: { name: string };
  academyName: string;
  roleLabel: string;
  logoutAction: () => Promise<void>;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const primary = items.filter((i) => i.primary).slice(0, 4);
  const groups = Array.from(new Set(items.map((i) => i.group)));
  const moreItems = items.filter((i) => !primary.includes(i));

  return (
    <div className="min-h-screen pb-24 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand text-lg font-bold text-white">أ</span>
            <div>
              <p className="font-display text-base font-bold leading-tight text-brand">{academyName}</p>
              <p className="text-xs text-ink-3">{user.name} · {roleLabel}</p>
            </div>
          </div>
          <form action={logoutAction}>
            <button type="submit" className="btn btn-ghost !min-h-10 !px-3 !text-sm">
              خروج
            </button>
          </form>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1400px] gap-6 px-4 py-6">
        <aside className="hidden w-60 shrink-0 md:block">
          <nav className="card sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto p-3">
            {groups.map((g) => {
              const groupItems = items.filter((i) => i.group === g);
              if (groupItems.length === 0) return null;
              return (
                <div key={g} className="mb-3">
                  <p className="mb-1 px-3 text-xs font-bold text-ink-3">{g}</p>
                  <ul className="space-y-1">
                    {groupItems.map((item) => {
                      const active = isActive(pathname, item.href);
                      return (
                        <li key={item.key}>
                          <Link
                            href={item.href}
                            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-bold transition ${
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
                </div>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1">{children}</main>
      </div>

      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-line bg-white/97 backdrop-blur md:hidden">
        <ul className="flex items-stretch justify-around px-1 py-1.5">
          {primary.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.key} className="flex-1">
                <Link
                  href={item.href}
                  className={`flex flex-col items-center gap-0.5 rounded-xl px-1 py-2 text-[11px] font-bold ${
                    active ? "bg-brand text-white" : "text-ink-2"
                  }`}
                >
                  <span className="text-lg" aria-hidden>{item.icon}</span>
                  {item.label}
                </Link>
              </li>
            );
          })}
          {moreItems.length > 0 ? (
            <li className="flex-1">
              <details className="group">
                <summary className="flex cursor-pointer list-none flex-col items-center gap-0.5 rounded-xl px-1 py-2 text-[11px] font-bold text-ink-2">
                  <span className="text-lg" aria-hidden>☰</span>
                  المزيد
                </summary>
                <div className="absolute bottom-16 left-2 right-2 max-h-[60vh] overflow-y-auto rounded-2xl border border-line bg-white p-3 shadow-xl">
                  {groups.map((g) => {
                    const groupItems = moreItems.filter((i) => i.group === g);
                    if (groupItems.length === 0) return null;
                    return (
                      <div key={g} className="mb-2">
                        <p className="mb-1 text-xs font-bold text-ink-3">{g}</p>
                        <div className="grid grid-cols-2 gap-2">
                          {groupItems.map((item) => (
                            <Link
                              key={item.key}
                              href={item.href}
                              className="flex items-center gap-2 rounded-xl bg-paper-2 px-3 py-3 text-sm font-bold text-brand"
                            >
                              <span aria-hidden>{item.icon}</span>
                              {item.label}
                            </Link>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </details>
            </li>
          ) : null}
        </ul>
      </nav>
    </div>
  );
}
