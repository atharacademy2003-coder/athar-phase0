import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

export default function NoAccessPage() {
  return (
    <div className="space-y-5">
      <PageHeader icon="" title="الصفحة دي مش من صلاحيتك" subtitle="حسابك مش مسموح له يفتح الصفحة دي." />
      <Card title="إيه اللي يحصل؟">
        <p className="text-sm text-ink-2">
          لو محتاج الصفحة دي في شغلك، اطلب من المدير يفتحهالك من صفحة «الحسابات والصلاحيات» — الصلاحيات بتتحدد لكل حساب لوحده.
        </p>
        <div className="mt-4">
          <Link href="/dashboard" className="btn btn-primary">
            رجوع للوحة اليوم
          </Link>
        </div>
      </Card>
    </div>
  );
}
