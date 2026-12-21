import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { financeSnapshot } from "@/lib/queries";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { monthLabel, todayEgypt } from "@/lib/format";
import { addPaymentAction } from "@/actions/finance";

export const dynamic = "force-dynamic";

function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export default async function DuePage({ searchParams }: { searchParams: Promise<{ paid?: string; err?: string; q?: string }> }) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "due");
  const today = todayEgypt();

  const q = (sp.q ?? "").trim();
  const all = (await financeSnapshot()).filter((s) => s.status === "active" && s.dueNow && (!q || s.name.includes(q)));
  const withMeta = all.map((s) => {
    const ended = s.packages.filter((p) => p.stage === "ended" && p.paid !== "paid");
    const oldest = ended[0];
    const lastDate = oldest?.lastDate ?? null;
    const late = lastDate ? Math.max(0, daysBetween(lastDate, today)) : 0;
    const owed = Math.max(0, s.totalPrice - s.totalPaid);
    return { ...s, ended, oldest, late, owed };
  });
  withMeta.sort((a, b) => b.late - a.late || b.owed - a.owed);

  const totalOwed = withMeta.reduce((acc, s) => acc + s.owed, 0);

  return (
    <div className="space-y-5">
      <PageHeader icon="🚨" title="مين يدفع دلوقتي" subtitle="الباقات اللي خلصت ولسه مش مدفوعة — مرتبة بالأقدم." />

      {sp.paid ? <div className="rounded-2xl border border-ok/30 bg-ok-soft p-3 text-sm font-bold text-ok">✅ الدفعة اتسجلت</div> : null}
      {sp.err ? <div className="rounded-2xl border border-danger/30 bg-danger-soft p-3 text-sm font-bold text-danger">{decodeURIComponent(sp.err)}</div> : null}

      <Card>
        <form method="get" className="flex gap-2">
          <input name="q" defaultValue={q} placeholder="ابحث باسم الطالب" className="field flex-1" />
          <button className="btn btn-primary">ابحث</button>
        </form>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="طلاب عليهم دفع" value={withMeta.length} icon="👤" tone={withMeta.length ? "danger" : "ok"} />
        <StatCard label="إجمالي المستحق" value={`${Math.round(totalOwed)} ج.م`} icon="💰" tone="gold" hint="من أسعار الباقات المكتوبة" />
      </div>

      {withMeta.length === 0 ? (
        <EmptyState title="مفيش حد عليه دفع دلوقتي" hint="كل الباقات اللي خلصت مدفوعة." icon="✅" />
      ) : (
        <div className="space-y-3">
          {withMeta.map((s) => (
            <Card key={s.id}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/students/${s.id}`} className="font-bold text-brand">{s.name}</Link>
                  <p className="text-xs text-ink-3">{s.teacherName} · {s.dueReason}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {s.ended.map((p) => (
                      <Badge key={p.id} tone="danger">{monthLabel(p.month)} · {p.netPaid > 0 ? `دفع ${p.netPaid}` : "مش مدفوعة"}</Badge>
                    ))}
                    {s.late > 0 ? <Badge tone="warn">متأخر {s.late} يوم</Badge> : null}
                  </div>
                </div>
                <form action={addPaymentAction} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="packageId" value={s.oldest?.id ?? 0} />
                  <input type="hidden" name="back" value="/due" />
                  <label className="text-xs font-bold text-ink-2">المبلغ
                    <input name="amount" type="number" step="0.01" defaultValue={s.owed || s.oldest?.price || 0} className="field mt-1 !min-h-10 !w-28 !text-sm" />
                  </label>
                  <label className="text-xs font-bold text-ink-2">طريقة الدفع
                    <select name="method" className="field mt-1 !min-h-10 !text-sm">
                      <option value="cash">كاش</option>
                      <option value="vodafone">فودافون كاش</option>
                      <option value="instapay">إنستاباي</option>
                      <option value="other">أخرى</option>
                    </select>
                  </label>
                  <button className="btn btn-gold !min-h-10 !text-sm">سجّل الدفع</button>
                </form>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
