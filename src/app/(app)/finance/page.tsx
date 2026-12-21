import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { financeSnapshot, type FinancePackage, type StudentFinance } from "@/lib/queries";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { monthLabel, todayEgypt } from "@/lib/format";
import { addPaymentAction } from "@/actions/finance";

export const dynamic = "force-dynamic";

const STAGE_TONE: Record<string, "ok" | "warn" | "danger" | "neutral"> = {
  begun: "ok",
  verge: "warn",
  ended: "danger",
  none: "neutral",
};
const STAGE_LABEL: Record<string, string> = { begun: "بدأ", verge: "على وشك الانتهاء", ended: "انتهت", none: "بدون باقة" };

function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

type Row = StudentFinance & {
  current: FinancePackage | null;
  late: number;
  owed: number;
  rank: number;
};

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; view?: string; paid?: string; reversed?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "finance");
  const today = todayEgypt();

  const all = (await financeSnapshot()).filter((s) => s.status !== "disabled");

  const rows: Row[] = all.map((s) => {
    const current = s.packages.length ? s.packages[s.packages.length - 1] : null;
    const ended = s.packages.filter((p) => p.stage === "ended" && p.paid !== "paid");
    const lastDate = ended[0]?.lastDate ?? null;
    const late = lastDate ? Math.max(0, daysBetween(lastDate, today)) : 0;
    const owed = Math.max(0, s.totalPrice - s.totalPaid);
    const rank = s.dueNow ? 0 : current?.stage === "verge" && current.paid !== "paid" ? 1 : current && current.paid !== "paid" ? 2 : 3;
    return { ...s, current, late, owed, rank };
  });

  const due = rows.filter((r) => r.dueNow);
  const verge = rows.filter((r) => !r.dueNow && r.current?.stage === "verge");
  const totalOwed = due.reduce((acc, r) => acc + r.owed, 0);
  const month = today.slice(0, 7);
  const paidThisMonth = all.reduce(
    (acc, s) => acc + s.packages.filter((p) => p.month === month && p.paid === "paid").reduce((a, p) => a + p.netPaid, 0),
    0,
  );

  const q = (sp.q ?? "").trim();
  const view = sp.view ?? "all";
  let shown = q ? rows.filter((r) => r.name.includes(q)) : rows;
  if (view === "due") shown = shown.filter((r) => r.dueNow);
  if (view === "verge") shown = shown.filter((r) => r.current?.stage === "verge");
  if (view === "paid") shown = shown.filter((r) => r.current?.paid === "paid");
  shown = [...shown].sort((a, b) => a.rank - b.rank || b.late - a.late || b.owed - a.owed);

  const chips = [
    { key: "all", label: `الكل (${rows.length})` },
    { key: "due", label: `عليهم دفع (${due.length})` },
    { key: "verge", label: `على وشك (${verge.length})` },
    { key: "paid", label: "مدفوع" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader icon="💰" title="مالية الطلاب" subtitle="نظرة واحدة: مين دفع، مين متأخر، ومين باقته خلصت أو على وشك." />

      {sp.paid ? <div className="rounded-2xl border border-ok/30 bg-ok-soft p-3 text-sm font-bold text-ok">✅ الدفعة اتسجلت</div> : null}
      {sp.reversed ? <div className="rounded-2xl border border-warn/30 bg-warn-soft p-3 text-sm font-bold text-warn">↩️ القيد العكسي اتسجل</div> : null}
      {sp.err ? <div className="rounded-2xl border border-danger/30 bg-danger-soft p-3 text-sm font-bold text-danger">{decodeURIComponent(sp.err)}</div> : null}

      <Card>
        <form method="get" className="flex flex-wrap gap-2">
          <input name="q" defaultValue={q} placeholder="ابحث باسم الطالب" className="field flex-1" />
          <input type="hidden" name="view" value={view} />
          <button className="btn btn-primary">ابحث</button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {chips.map((c) => (
            <Link
              key={c.key}
              href={`/finance?view=${c.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className={`rounded-full px-3 py-1.5 text-xs font-bold ${view === c.key ? "bg-brand text-white" : "bg-paper-2 text-ink-2"}`}
            >
              {c.label}
            </Link>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="عليهم دفع دلوقتي" value={due.length} icon="🚨" tone={due.length ? "danger" : "ok"} hint={`${Math.round(totalOwed)} ج.م مستحق`} />
        <StatCard label="على وشك الانتهاء" value={verge.length} icon="⏳" tone={verge.length ? "warn" : "ok"} />
        <StatCard label="باقات مدفوعة الشهر ده" value={`${Math.round(paidThisMonth)} ج.م`} icon="✅" tone="ok" hint={monthLabel(month)} />
        <StatCard label="طلاب شغّالين" value={all.filter((s) => s.status === "active").length} icon="🧑‍🎓" />
      </div>

      {shown.length === 0 ? (
        <EmptyState title="مفيش طلاب في الفلتر ده" hint="أضف طالب وباقته من صفحة الطلاب." icon="💰" />
      ) : (
        <div className="space-y-2">
          {shown.map((r) => (
            <div
              key={r.id}
              className={`rounded-[18px] border p-3 ${
                r.dueNow ? "border-danger/30 bg-danger-soft/40" : r.current?.stage === "verge" ? "border-warn/30 bg-warn-soft/30" : "border-line bg-white"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link href={`/students/${r.id}`} className="font-bold text-brand">{r.name}</Link>
                  <p className="text-xs text-ink-3">{r.teacherName} · {r.paymentMode === "prepaid" ? "مقدم" : "مؤخر"}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {r.current ? (
                    <>
                      <Badge tone={STAGE_TONE[r.current.stage]}>{STAGE_LABEL[r.current.stage]}</Badge>
                      <Badge tone="neutral">{monthLabel(r.current.month)} · باقي {r.current.remaining}</Badge>
                      <Badge tone={r.current.paid === "paid" ? "ok" : r.current.paid === "partial" ? "warn" : "danger"}>
                        {r.current.paid === "paid" ? "مدفوع" : r.current.paid === "partial" ? `دفع ${r.current.netPaid} من ${r.current.price}` : "مش مدفوع"}
                      </Badge>
                    </>
                  ) : (
                    <Badge tone="neutral">بدون باقة</Badge>
                  )}
                  {r.dueNow && r.late > 0 ? <Badge tone="danger">متأخر {r.late} يوم</Badge> : null}
                  {r.owed > 0 ? <Badge tone="gold">{Math.round(r.owed)} ج.م</Badge> : null}
                </div>
              </div>

              {r.current && r.current.paid !== "paid" ? (
                <form action={addPaymentAction} className="mt-2 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="packageId" value={r.current.id} />
                  <input type="hidden" name="back" value="/finance" />
                  <input name="amount" type="number" step="0.01" defaultValue={r.current.price || r.owed || ""} placeholder="المبلغ" className="field !min-h-10 !w-28 !text-sm" />
                  <select name="method" className="field !min-h-10 !w-36 !text-sm">
                    <option value="cash">كاش</option>
                    <option value="vodafone">فودافون كاش</option>
                    <option value="instapay">إنستاباي</option>
                    <option value="other">أخرى</option>
                  </select>
                  <input name="reference" placeholder="رقم العملية (اختياري)" className="field !min-h-10 !w-44 !text-sm" />
                  <button className="btn btn-gold !min-h-10 !text-sm">سجّل الدفع</button>
                </form>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
