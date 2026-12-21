import { ensureDailyBackup, pruneBackups } from "@/lib/backup";

export const dynamic = "force-dynamic";

/**
 * باك أب تلقائي — يتعمل مرة واحدة في اليوم (بتوقيت مصر).
 * يقدر يتنده من أي مجدول مجاني (مثلاً Vercel Cron أو GitHub Actions) بطلب GET.
 * لو فيه نسخة تلقائية النهاردة بالفعل، بيعمل حاجة تانية غير التنظيم.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const provided = request.headers.get("authorization")?.replace("Bearer ", "");
    if (provided !== secret) {
      return Response.json({ ok: false, error: "غير مصرح" }, { status: 401 });
    }
  }

  const result = await ensureDailyBackup().catch(() => ({ created: false, id: undefined }));
  const pruned = await pruneBackups().catch(() => 0);
  return Response.json({ ok: true, created: result.created, backupId: result.id, pruned });
}
