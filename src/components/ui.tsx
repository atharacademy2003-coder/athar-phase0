import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  icon,
  action,
}: {
  title: string;
  subtitle?: string;
  icon?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        {icon ? (
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand text-xl text-white">
            {icon}
          </span>
        ) : null}
        <div>
          <h1 className="text-2xl font-bold text-brand sm:text-3xl">{title}</h1>
          {subtitle ? <p className="mt-1 text-15 text-ink-2">{subtitle}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

export function Card({
  children,
  className = "",
  title,
  hint,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
  hint?: string;
}) {
  return (
    <section className={`card p-4 sm:p-5 ${className}`}>
      {title ? (
        <header className="mb-4">
          <h2 className="font-display text-lg font-bold text-brand">{title}</h2>
          {hint ? <p className="mt-1 text-sm text-ink-2">{hint}</p> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "neutral",
  icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "neutral" | "ok" | "warn" | "danger" | "gold";
  icon?: string;
}) {
  const toneClass: Record<string, string> = {
    neutral: "bg-white border-line",
    ok: "bg-ok-soft border-ok/25",
    warn: "bg-warn-soft border-warn/25",
    danger: "bg-danger-soft border-danger/25",
    gold: "bg-gold-soft/60 border-gold/35",
  };
  const valueClass: Record<string, string> = {
    neutral: "text-brand",
    ok: "text-ok",
    warn: "text-warn",
    danger: "text-danger",
    gold: "text-[#8a6d14]",
  };
  return (
    <div className={`rise rounded-[18px] border p-4 ${toneClass[tone]}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-ink-2">{label}</span>
        {icon ? <span aria-hidden>{icon}</span> : null}
      </div>
      <div className={`num mt-2 text-3xl font-extrabold ${valueClass[tone]}`}>{value}</div>
      {hint ? <div className="mt-1 text-xs text-ink-3">{hint}</div> : null}
    </div>
  );
}

const BADGE_TONES: Record<string, string> = {
  neutral: "bg-paper-3 text-ink-2",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  gold: "bg-gold-soft text-[#8a6d14]",
  brand: "bg-brand-soft text-brand",
};

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: keyof typeof BADGE_TONES;
}) {
  return <span className={`badge ${BADGE_TONES[tone]}`}>{children}</span>;
}

export function EmptyState({
  title,
  hint,
  icon = "📭",
}: {
  title: string;
  hint?: string;
  icon?: string;
}) {
  return (
    <div className="rounded-[18px] border border-dashed border-line bg-paper-2/50 px-6 py-10 text-center">
      <div className="text-4xl" aria-hidden>
        {icon}
      </div>
      <p className="mt-3 font-display text-lg font-bold text-brand">{title}</p>
      {hint ? <p className="mt-1 text-sm text-ink-2">{hint}</p> : null}
    </div>
  );
}

/** شاشة التأكيد قبل أي تعديل على داتا حقيقية */
export function ConfirmNotice({
  title = "قبل ما تحفظ",
  lines,
}: {
  title?: string;
  lines: string[];
}) {
  return (
    <div className="rounded-[18px] border border-warn/30 bg-warn-soft p-4">
      <p className="font-display text-base font-bold text-warn">⚠️ {title}</p>
      <ul className="mt-2 space-y-1 text-sm text-ink-2">
        {lines.map((l) => (
          <li key={l}>• {l}</li>
        ))}
      </ul>
    </div>
  );
}

export function Money({ value }: { value: number | string }) {
  const n = typeof value === "number" ? value : Number(value || 0);
  return (
    <span className="num font-bold text-brand">
      {new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n)}
      <span className="mr-1 text-xs font-bold text-ink-3"> ج.م</span>
    </span>
  );
}
