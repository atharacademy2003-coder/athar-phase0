import { db } from "@/db";
import { auditLog } from "@/db/schema";

export type AuditInput = {
  actorUserId?: number | null;
  actorName?: string | null;
  action: string;
  entity: string;
  entityId?: number | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
};

/** كل حركة حساسة تتعمل لازم تعدي هنا — مين، إمتى، إيه اللي اتغير قبل وبعد */
export async function logAudit(input: AuditInput): Promise<void> {
  try {
    await db.insert(auditLog).values({
      actorUserId: input.actorUserId ?? null,
      actorName: input.actorName ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      before: (input.before ?? null) as never,
      after: (input.after ?? null) as never,
      reason: input.reason ?? null,
    });
  } catch {
    // اللوج ما يبوّظش العملية نفسها أبدًا
  }
}
