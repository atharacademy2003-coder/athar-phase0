import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser, hasAnyUser } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (!(await hasAnyUser())) redirect("/setup");
  const user = await getSessionUser();
  if (user) redirect("/dashboard");

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-5 py-10">
      <div className="rise card p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-brand text-3xl text-white">
            أ
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-brand">منصة أثر</h1>
          <p className="mt-2 text-sm text-ink-2">دخول المدير والمشرف والمعلم</p>
        </div>
        <LoginForm />
        <div className="mt-6 rounded-2xl bg-paper-2 p-4 text-sm text-ink-2">
          <p className="font-bold text-brand">نسي الباسورد؟</p>
          <p className="mt-1">
            مرحلة 0: اطلب من المدير إنه يعمل لك نسخة دخول مؤقتة من صفحة «الحسابات».
            استرجاع الباسورد الذاتي (لينك مرة واحدة أو كود على الموبايل) بيتم في المرحلة 1.
          </p>
        </div>
        <p className="mt-4 text-center text-xs text-ink-3">
          <Link href="/" className="underline">
            الرجوع للرئيسية
          </Link>
        </p>
      </div>
    </main>
  );
}
