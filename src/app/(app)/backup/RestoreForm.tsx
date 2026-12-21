"use client";

import { useActionState } from "react";
import { restoreBackup, type RestoreState } from "@/actions/data";

const initial: RestoreState = {};

export function RestoreForm({ backupId, label }: { backupId: number; label: string }) {
  const [state, action, pending] = useActionState(restoreBackup, initial);

  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-sm font-bold text-danger">
        استعادة النسخة دي (بيستبدل الداتا كلها)
      </summary>
      <form action={action} className="mt-3 space-y-3 rounded-2xl bg-danger-soft p-4">
        <input type="hidden" name="backupId" value={backupId} />
        <p className="text-sm text-ink-2">
          هتستبدل الداتا الحالية كلها بمحتوى النسخة: <span className="font-bold">{label}</span>.
          مفيش رجوع بعد الاستعادة غير نسخة أحدث.
        </p>
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-ink-2">
            اكتب «استعادة» بالحرف عشان تتأكد
          </span>
          <input name="confirmText" className="field" placeholder="استعادة" required />
        </label>
        {state.error ? (
          <p className="rounded-xl bg-white px-3 py-2 text-sm font-bold text-danger">{state.error}</p>
        ) : null}
        {state.ok ? (
          <p className="rounded-xl bg-ok-soft px-3 py-2 text-sm font-bold text-ok">
            ✅ الاستعادة تمت — حدّث الصفحة.
          </p>
        ) : null}
        <button type="submit" className="btn btn-danger" disabled={pending}>
          {pending ? "..." : "نعم، استعادة"}
        </button>
      </form>
    </details>
  );
}
