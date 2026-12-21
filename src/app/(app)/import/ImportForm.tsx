"use client";

import { useActionState } from "react";
import { previewImport, type ImportState } from "@/actions/data";
import { currentMonthEgypt } from "@/lib/format";

const initial: ImportState = {};

export function ImportForm() {
  const [state, action, pending] = useActionState(previewImport, initial);

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-sm font-bold text-ink-2">ملف CSV</span>
          <input
            name="file"
            type="file"
            accept=".csv,text/csv,.txt"
            className="field file:ml-3 file:rounded-lg file:border-0 file:bg-brand file:px-3 file:py-2 file:text-white"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-ink-2">شهر الباقات</span>
          <input
            name="month"
            type="month"
            defaultValue={currentMonthEgypt()}
            className="field num"
            required
          />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-ink-2">
            المدة الافتراضية للطالب اللي الاسم مش فيها مدة
          </span>
          <select name="defaultMinutes" defaultValue="30" className="field">
            <option value="30">٣٠ دقيقة</option>
            <option value="45">٤٥ دقيقة</option>
            <option value="60">٦٠ دقيقة</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-ink-2">أو الصق محتوى الملف</span>
          <textarea
            name="pasted"
            rows={3}
            className="field"
            placeholder="اسم المعلم,اسم الطالب,موعد الحصة,..."
          />
        </label>
      </div>
      {state.error ? (
        <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-bold text-danger">{state.error}</p>
      ) : null}
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "..." : "🔍 اعرض جدول المراجعة"}
      </button>
    </form>
  );
}
