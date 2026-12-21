import { eq } from "drizzle-orm";
import { db } from "@/db";
import { backups } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user || user.role !== "manager") {
    return Response.json({ error: "للمدير بس" }, { status: 403 });
  }
  const { id } = await params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId)) {
    return Response.json({ error: "معرّف غير صالح" }, { status: 400 });
  }

  const rows = await db.select().from(backups).where(eq(backups.id, numericId)).limit(1);
  const backup = rows[0];
  if (!backup) return Response.json({ error: "النسخة مش موجودة" }, { status: 404 });

  await logAudit({
    actorUserId: user.id,
    actorName: user.name,
    action: "backup.download",
    entity: "backups",
    entityId: backup.id,
  });

  const stamp = backup.createdAt.toISOString().slice(0, 10);
  return new Response(JSON.stringify(backup.payload, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="athar-backup-${backup.kind}-${stamp}-${backup.id}.json"`,
    },
  });
}
