import { redirect } from "next/navigation";
import { getSessionUser, hasAnyUser } from "@/lib/auth";
import { SetupForm } from "./SetupForm";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (await hasAnyUser()) {
    const user = await getSessionUser();
    redirect(user ? "/dashboard" : "/login");
  }
  const needsKey = Boolean(process.env.SETUP_KEY);

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-5 py-10">
      <div className="rise card p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-brand text-3xl text-white">
            أ
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-brand">تشغيل منصة أثر</h1>
          <p className="mt-2 text-sm text-ink-2">
            الخطوة دي بتعملها مرة واحدة بس — بتعمل حساب المدير عشان تقدر تفتح المنصة.
          </p>
        </div>
        <SetupForm needsKey={needsKey} />
      </div>
    </main>
  );
}
