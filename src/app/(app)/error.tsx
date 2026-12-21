"use client";

import Link from "next/link";

/** شاشة خطأ عامة جوه التطبيق — لو الصفحة مش من صلاحية المستخدم بنقولها بالعربي بدل شاشة الخطأ. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const forbidden = String(error?.message ?? "").includes("FORBIDDEN");

  return (
    <div dir="rtl" className="mx-auto max-w-xl rounded-2xl border border-line bg-white p-8 text-center">
      <h2 className="font-display text-2xl font-bold text-brand">
        {forbidden ? "الصفحة دي مش من صلاحيتك" : "حصلت مشكلة في تحميل الصفحة"}
      </h2>
      <p className="mt-2 text-sm text-ink-2">
        {forbidden
          ? "لو محتاجها، اطلب من المدير يفتحهالك من صفحة «الحسابات والصلاحيات»."
          : "جرّب تحدّث الصفحة، ولو المشكلة فضلت كلّم الإدارة."}
      </p>
      <div className="mt-5 flex justify-center gap-3">
        <Link href="/dashboard" className="btn btn-primary">
          رجوع للوحة اليوم
        </Link>
        {!forbidden ? (
          <button type="button" onClick={reset} className="btn btn-ghost">
            جرّب تاني
          </button>
        ) : null}
      </div>
    </div>
  );
}
