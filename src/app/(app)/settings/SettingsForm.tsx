"use client";

import { useActionState } from "react";
import { saveSettings, type SettingsState } from "@/actions/data";

const initial: SettingsState = {};

export function SettingsForm({
  academyName,
  tagline,
  recordWindowHours,
  closeAfterDays,
}: {
  academyName: string;
  tagline: string;
  recordWindowHours: number;
  closeAfterDays: number;
}) {
  const [state, action, pending] = useActionState(saveSettings, initial);

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-ink-2">اسم الأكاديمية</span>
          <input name="academyName" defaultValue={academyName} className="field" required />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-ink-2">وصف قصير (سطر تحت الاسم)</span>
          <input name="tagline" defaultValue={tagline} className="field" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-ink-2">
            قبل ميعاد الحصة بكام ساعة المعلم يقدر يسجل؟
          </span>
          <input
            name="recordWindowHours"
            type="number"
            min={0}
            max={48}
            defaultValue={recordWindowHours}
            className="field num"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-ink-2">
            الحصة اللي ما اتسجلتش تفضل مفتوحة كام يوم؟
          </span>
          <input
            name="closeAfterDays"
            type="number"
            min={0}
            max={7}
            defaultValue={closeAfterDays}
            className="field num"
          />
        </label>
      </div>
      {state.error ? (
        <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-bold text-danger">{state.error}</p>
      ) : null}
      {state.ok ? (
        <p className="rounded-xl bg-ok-soft px-4 py-3 text-sm font-bold text-ok">✅ الإعدادات اتخزنت</p>
      ) : null}
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "..." : "💾 خزّن الإعدادات"}
      </button>
    </form>
  );
}
