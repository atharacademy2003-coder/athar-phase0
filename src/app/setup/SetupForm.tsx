"use client";

import { useActionState } from "react";
import { setupManager, type AuthState } from "@/actions/auth";

const initial: AuthState = {};

export function SetupForm({ needsKey }: { needsKey: boolean }) {
  const [state, action, pending] = useActionState(setupManager, initial);

  return (
    <form action={action} className="space-y-4">
      {needsKey ? (
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-ink-2">مفتاح التشغيل الأول</span>
          <input name="setupKey" type="password" className="field" placeholder="زي ما هو في إعدادات الاستضافة" />
        </label>
      ) : null}
      <label className="block">
        <span className="mb-1 block text-sm font-bold text-ink-2">اسمك</span>
        <input name="name" className="field" placeholder="اسم المدير" required />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-bold text-ink-2">الإيميل (اختياري)</span>
        <input name="email" type="email" className="field" placeholder="example@mail.com" />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-bold text-ink-2">رقم الموبايل (اختياري)</span>
        <input name="phone" className="field" placeholder="01xxxxxxxxx" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-ink-2">الباسورد</span>
          <input name="password" type="password" className="field" required minLength={8} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold text-ink-2">تأكيد الباسورد</span>
          <input name="confirm" type="password" className="field" required minLength={8} />
        </label>
      </div>
      {state.error ? (
        <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-bold text-danger">{state.error}</p>
      ) : null}
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>
        {pending ? "..." : "ابدأ المنصة"}
      </button>
      <p className="text-xs text-ink-3">
        الحساب ده مدير — بيشوف كل حاجة. بعد كده هتعمل حسابات المعلمين والمشرفين بدعوات من المنصة.
      </p>
    </form>
  );
}
