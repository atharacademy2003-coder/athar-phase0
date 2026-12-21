import { permissionsFor, can } from "@/lib/perm";
import type { SessionUser } from "@/lib/auth";
import { getRules, teacherForUser } from "@/lib/queries";
import { addDays } from "@/lib/format";

/** تحويل تاريخ ووقت بتوقيت مصر للحظة حقيقية (مع مراعاة التوقيت الصيفي) */
export function cairoInstant(date: string, time: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const utcGuess = Date.UTC(y, m - 1, d, hh, mm);
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Cairo",
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  const parts = dtf.formatToParts(new Date(utcGuess));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asCairo = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
  const offset = asCairo - utcGuess;
  return new Date(utcGuess - offset);
}

export type SessionAccess = { canEdit: boolean; reason?: string; opensAt?: Date; closesAt?: Date };

export async function sessionAccess(
  user: SessionUser,
  session: { id: number; teacherId: number; date: string; startTime: string },
  opts?: { hasSharedReport?: boolean },
): Promise<SessionAccess> {
  const rules = await getRules();
  const start = cairoInstant(session.date, session.startTime);
  const now = new Date();
  const opensAt = new Date(start.getTime() - rules.recordWindowHours * 3600_000);
  const closesAt = cairoInstant(addDays(session.date, rules.closeAfterDays), "23:59");

  if (user.role === "manager") return { canEdit: true, opensAt, closesAt };
  if (user.role === "supervisor") {
    const perms = await permissionsFor(user);
    if (can(perms, "sessions", "edit")) return { canEdit: true, opensAt, closesAt };
    return { canEdit: false, reason: "مش مسموح لك تعدّل الحصص", opensAt, closesAt };
  }
  if (user.role === "teacher") {
    const t = await teacherForUser(user.id);
    if (!t || t.id !== session.teacherId) return { canEdit: false, reason: "دي حصة معلم تاني", opensAt, closesAt };
    if (opts?.hasSharedReport) return { canEdit: false, reason: "التقرير اتبعت — مينفعش يتعدل", opensAt, closesAt };
    if (now < opensAt) return { canEdit: false, reason: "الحصة هتفتح قبل ميعادها بـ6 ساعات", opensAt, closesAt };
    if (now > closesAt) return { canEdit: false, reason: "الحصة اتقفلت — كلّم الإدارة", opensAt, closesAt };
    return { canEdit: true, opensAt, closesAt };
  }
  return { canEdit: false, reason: "مش مسموح", opensAt, closesAt };
}
