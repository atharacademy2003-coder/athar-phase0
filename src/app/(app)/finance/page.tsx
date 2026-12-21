import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { financeSnapshot } from "@/lib/queries";
import { Card, EmptyState, PageHeader } from "@/components/ui";


export const dynamic = "force-dynamic";

function Dots({ consumed, capacity }: { consumed: number; capacity: number }) {
  const total = Math.min(capacity, 12);
  return (
    <span className="inline-flex flex-wrap gap-0.5">
      {Array.from({ length: total }).map((_, i) => (
        <span key={i} className={`h-2 w-2 rounded-full ${i < consumed ? "bg-brand" : "bg-line"}`} />
      ))}
      {capacity > 12 ? <span className="num text-[10px] text-ink-3">+{capacity - 12}</span> : null}
    </span>
  );
}

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "finance");

  const all = (await financeSnapshot()).filter((s) => s.status !== "disabled");
  const q = (sp.q ?? "").trim();
  const rows = q ? all.filter((s) => s.name.includes(q)) : all;

  const prepaid = rows.filter((s) => s.paymentMode === "prepaid");
  const postpaid = rows.filter((s) => s.paymentMode !== "prepaid");

  const Column = ({ title, list, tone }: { title: string; list: typeof rows; tone: "ok" | "danger" }) => (
    <div>
      <p className={`mb-2 text-sm font-bold ${tone === "ok" ? "text-ok" : "text-danger"}`}>{title} ({list.length})</p>
      <div className="space-y-1">
        {list.length === 0 ? <p className="text-xs text-ink-3">مفيش</p> : list.map((s) => {
          const last = s.packages[s.packages.length - 1];
          return (
            <Link key={s.id} href={`/students/${s.id}`} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm hover:bg-paper-2">
              <span className="truncate font-bold text-brand">{s.name}</span>
              <span className="flex shrink-0 items-center gap-2">
                {last ? <Dots consumed={last.consumed} capacity={last.capacity} /> : null}
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${s.dueNow ? "bg-danger-soft text-danger" : last?.paid === "paid" ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`}>
                  {s.dueNow ? "متأخر" : last?.paid === "paid" ? "مدفوع" : "مستحق"}
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader icon="💰" title="مالية الطلاب ١" subtitle="يمين: اللي بيدفعوا مقدم · شمال: اللي بيدفعوا مؤخر. النقط = حصص الباقة." />

      <Card title="بحث">
        <form method="get" className="flex gap-2">
          <input name="q" defaultValue={q} placeholder="اسم الطالب" className="field" />
          <button className="btn btn-primary">ابحث</button>
        </form>
      </Card>

      {rows.length === 0 ? <EmptyState title="مفيش طلاب" icon="💰" /> : (
        <Card title="الطلاب">
          <div className="grid gap-6 sm:grid-cols-2">
            <Column title="مقدم" list={prepaid} tone="ok" />
            <Column title="مؤخر" list={postpaid} tone="danger" />
          </div>
        </Card>
      )}
    </div>
  );
}
