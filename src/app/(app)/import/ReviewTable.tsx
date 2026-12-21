"use client";

import { useMemo, useState } from "react";
import { commitImport, rejectImport } from "@/actions/data";

export type ReviewRow = {
  i: number;
  label: string;
  teacher: string;
  schedule: string;
  minutes: number | null;
  rate: number | null;
  carried: number | null;
  monthly: number | null;
  wage: number | null;
  gift: number | null;
  discount: number | null;
  warnings: string[];
  invalid: boolean;
};

export function ReviewTable({
  batchId,
  kind,
  month,
  rows,
}: {
  batchId: number;
  kind: "teachers" | "students";
  month: string;
  rows: ReviewRow[];
}) {
  const [excluded, setExcluded] = useState<Set<number>>(
    new Set(rows.filter((r) => r.invalid).map((r) => r.i)),
  );
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return rows;
    return rows.filter((r) => r.label.includes(q) || r.teacher.includes(q));
  }, [rows, query]);

  const willCreate = rows.filter((r) => !excluded.has(r.i) && !r.invalid).length;

  function toggle(i: number) {
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-lg font-bold text-brand">
            جدول المراجعة — {rows.length} صف من الملف
          </p>
          <p className="mt-1 text-sm text-ink-2">
            الشهر: <span className="num font-bold">{month}</span> · اللي هيتكتب:{" "}
            <span className="num font-bold">{willCreate}</span> صف · مستبعد:{" "}
            <span className="num font-bold">{rows.length - willCreate}</span>
          </p>
        </div>
        <input
          className="field max-w-xs"
          placeholder="ابحث بالاسم"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="overflow-x-auto rounded-[18px] border border-line">
        <table className="table">
          <thead>
            <tr>
              <th>يُكتب؟</th>
              <th>{kind === "teachers" ? "اسم المعلم" : "اسم الطالب"}</th>
              <th>المعلم</th>
              {kind === "students" ? <th>الميعاد (زي الملف)</th> : null}
              <th>المدة</th>
              <th>أجر الساعة</th>
              <th>المرحّل</th>
              <th>حصص الشهر</th>
              {kind === "students" ? <th>الراتب</th> : null}
              {kind === "students" ? <th>هدية</th> : null}
              <th>ملاحظات</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.i} className={excluded.has(r.i) ? "opacity-40" : ""}>
                <td>
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-[#0e3b2e]"
                    checked={!excluded.has(r.i)}
                    onChange={() => toggle(r.i)}
                    aria-label={`تضمين ${r.label}`}
                  />
                </td>
                <td className="font-bold">{r.label || "—"}</td>
                <td>{r.teacher || "—"}</td>
                {kind === "students" ? <td className="text-sm">{r.schedule || "—"}</td> : null}
                <td className="num">{r.minutes ?? "—"}</td>
                <td className="num">{r.rate ?? "—"}</td>
                <td className="num">{r.carried ?? "—"}</td>
                <td className="num">{r.monthly ?? "—"}</td>
                {kind === "students" ? <td className="num">{r.wage ?? "—"}</td> : null}
                {kind === "students" ? <td className="num">{r.gift ?? "—"}</td> : null}
                <td className="text-xs">
                  {r.invalid ? (
                    <span className="badge bg-danger-soft text-danger">ناقص بيانات</span>
                  ) : r.warnings.length > 0 ? (
                    <span className="text-warn">{r.warnings.join(" · ")}</span>
                  ) : (
                    <span className="text-ink-3">تمام</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-[18px] border border-warn/30 bg-warn-soft p-4">
        <p className="font-display text-base font-bold text-warn">⚠️ قبل ما تحفظ — اقرا ده</p>
        <ul className="mt-2 space-y-1 text-sm text-ink-2">
          <li>• اللي هيتكتب: {willCreate} صف. اللي مستبعد مش هيتكتب خلاص.</li>
          <li>• اللي موجود بالاسم نفسه هيتحدّث (الميعاد والمدة وأجر الساعة) — وكل تغيير هيتسجل في سجل الحركات بالقيمة قبل وبعد.</li>
          <li>• اللي مش موجود هيتضاف جديد، وباقة الشهر بتتعمل بسعر فاضي لحد ما الإدارة تكتبه.</li>
          <li>• أرقام الشيت التاريخية بتتخزن زي ما هي للمراجعة، ومش بتتغير.</li>
          <li>• بعد الحفظ ممكن تعمل باك أب من صفحة الباك أب.</li>
        </ul>
      </div>

      <div className="flex flex-wrap gap-3">
        <form action={commitImport}>
          <input type="hidden" name="batchId" value={batchId} />
          <input type="hidden" name="excluded" value={[...excluded].join(",")} />
          <button type="submit" className="btn btn-primary">
            ✅ تأكيد الحفظ ({willCreate})
          </button>
        </form>
        <form action={rejectImport}>
          <input type="hidden" name="batchId" value={batchId} />
          <button type="submit" className="btn btn-ghost">
            ↩️ رفض ومفيش حاجة تتكتب
          </button>
        </form>
      </div>
    </div>
  );
}
