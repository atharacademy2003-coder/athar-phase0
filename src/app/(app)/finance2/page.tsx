import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { financeSnapshot, type FinancePackage } from "@/lib/queries";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { monthLabel } from "@/lib/format";
import { addPaymentAction } from "@/actions/finance";

export const dynamic = "force-dynamic";

const STAGE_BG: Record<string, string> = {
  begun: "bg-ok-soft border-ok/40 text-ok",
  verge: "bg-warn-soft border-warn/40 text-warn",
  ended: "bg-danger-soft border-danger/40 text-danger",
  none: "bg-paper-2 border-line text-ink-3",
};
const STAGE_LABEL: Record<string, string> = { begun: "بدأ", verge: "على وشك", ended: "انتهى", none: "—" };

function PackageBox({ pkg, studentId }: { pkg: FinancePackage; studentId: number }) {
  const paid = pkg.paid === "paid";
  return (
    <div className={`rounded-2xl border p-2 ${STAGE_BG[pkg.stage]}`}>
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-bold">{monthLabel(pkg.month)}</span>
        <span
          aria-label={paid ? "مدفوعة" : "غير مدفوعة"}
          className={`grid h-5 w-5 place-items-center text-[11px] font-bold ${paid ? "rounded-full bg-ok text-white" : "rounded-sm bg-danger text-white"}`}
        >
          {paid ? "✓" : ""}
        </span>
      </div>
      <p className="mt-1 text-[11px] font-bold">{STAGE_LABEL[pkg.stage]} · باقي {pkg.remaining}</p>
      {!paid ? (
        <form action={addPaymentAction} className="mt-1 flex gap-1">
          <input type="hidden" name="packageId" value={pkg.id} />
          <input type="hidden" name="back" value={`/finance2?paidStudent=${studentId}`} />
          <input name="amount" type="number" step="0.01" defaultValue={pkg.price || ""} placeholder="المبلغ" className="field !min-h-8 !w-full !px-1 !py-0 !text-[11px]" />
          <button className="btn btn-gold !min-h-8 !px-2 !text-[11px]">دفع</button>
        </form>
      ) : null}
    </div>
  );
}

export default async function Finance2Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; paidStudent?: string }>;
}) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "finance2");

  const all = await financeSnapshot();
  const visible = all.filter((s) => s.status !== "disabled");
  const q = (sp.q ?? "").trim();
  const rows = q ? visible.filter((s) => s.name.includes(q)) : visible;

  const deferred = visible.filter((s) => s.packages.some((p) => p.stage === "ended" && p.paid !== "paid"));
  const prepaid = visible.filter((s) => s.packages.length > 0 && s.packages.every((p) => p.paid === "paid"));

  return (
    <div className="space-y-5">
      <PageHeader icon="🧮" title="مالية الطلاب ٢" subtitle="لكل طالب: باقات الشهور، وحالة كل باقة — بدأ / على وشك / انتهى، ومدفوعة ولا لأ." />

      {sp.paidStudent ? (
        <div className="rounded-2xl border border-ok/30 bg-ok-soft p-3 text-sm font-bold text-ok">✅ الدفعة اتسجلت</div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-[18px] border border-danger/30 bg-danger-soft p-4">
          <p className="text-sm font-bold text-danger">مؤخر — خلصت باقتهم ولسه مدفعوش</p>
          <p className="num mt-1 text-3xl font-extrabold text-danger">{deferred.length}</p>
        </div>
        <div className="rounded-[18px] border border-ok/30 bg-ok-soft p-4">
          <p className="text-sm font-bold text-ok">مقدم — دفعوا</p>
          <p className="num mt-1 text-3xl font-extrabold text-ok">{prepaid.length}</p>
        </div>
      </div>

      <Card title="بحث">
        <form method="get" className="flex gap-2">
          <input name="q" defaultValue={q} placeholder="اسم الطالب" className="field" />
          <button className="btn btn-primary">ابحث</button>
        </form>
      </Card>

      {rows.length === 0 ? (
        <EmptyState title="مفيش طلاب" hint="أضف طالب وباقته عشان تظهر هنا." icon="🧮" />
      ) : (
        <div className="space-y-3">
          {rows.map((s) => (
            <div key={s.id} className="card p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <Link href={`/students/${s.id}`} className="font-bold text-brand">{s.name}</Link>
                <span className="text-xs text-ink-3">{s.teacherName}</span>
              </div>
              {s.packages.length === 0 ? (
                <p className="text-xs text-ink-3">مفيش باقات مسجلة</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                  {s.packages.slice(-6).map((p) => (
                    <PackageBox key={p.id} pkg={p} studentId={s.id} />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
