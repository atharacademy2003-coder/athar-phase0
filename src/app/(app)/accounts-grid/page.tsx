import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { financeSnapshot } from "@/lib/queries";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { currentMonthEgypt, monthLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AccountsGridPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "accountsgrid");

  const all = (await financeSnapshot()).filter((s) => s.status !== "disabled");
  const q = (sp.q ?? "").trim();
  const rows = q ? all.filter((s) => s.name.includes(q)) : all;

  const months = Array.from(new Set(all.flatMap((s) => s.packages.map((p) => p.month)))).sort();
  if (months.length === 0) months.push(currentMonthEgypt());

  return (
    <div className="space-y-5">
      <PageHeader icon="🗂️" title="حسابات الطلاب" subtitle="كل الشهور جانب بعض. الأخضر = مدفوع بالمبلغ، الرمادي = لسه." />

      <Card title="بحث">
        <form method="get" className="flex gap-2">
          <input name="q" defaultValue={q} placeholder="اسم الطالب" className="field" />
          <button className="btn btn-primary">ابحث</button>
        </form>
      </Card>

      {rows.length === 0 ? <EmptyState title="مفيش طلاب" icon="🗂️" /> : (
        <Card>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th className="sticky right-0 bg-paper-2">الطالب</th>
                  <th>المعلم</th>
                  {months.map((m) => <th key={m} className="!text-center">{monthLabel(m)}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td className="sticky right-0 bg-white font-bold">
                      <Link href={`/students/${s.id}`} className="text-brand">{s.name}</Link>
                    </td>
                    <td className="text-xs text-ink-3">{s.teacherName}</td>
                    {months.map((m) => {
                      const p = s.packages.find((x) => x.month === m);
                      if (!p) return <td key={m} className="text-center text-ink-3">—</td>;
                      const paid = p.paid === "paid";
                      return (
                        <td key={m} className="!text-center">
                          <span className={`inline-block rounded-lg px-2 py-1 text-xs font-bold ${paid ? "bg-ok-soft text-ok" : p.paid === "partial" ? "bg-warn-soft text-warn" : "bg-paper-2 text-ink-3"}`}>
                            {paid ? `${p.netPaid}` : p.paid === "partial" ? `${p.netPaid}/${p.price}` : "—"}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
