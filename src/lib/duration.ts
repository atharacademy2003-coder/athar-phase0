/** تحويل الأرقام العربية-الهندية (٤٥) لأرقام لاتينية (45) */
export function toAsciiDigits(s: string): string {
  return s.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) =>
    String(
      d.codePointAt(0)! >= 0x06f0
        ? d.codePointAt(0)! - 0x06f0
        : d.codePointAt(0)! - 0x0660,
    ),
  );
}

/**
 * المدة من الاسم زي ما هي مكتوبة في الشيت:
 * «( 45 دقيقة )» → 45 · «ساعة» → 60 · «ساعة ونص» → 90 · «نص» → 30
 * بترجع null لو الاسم مش فيه مدة — والوقت ده بناخد المدة الافتراضية المختارة من الإدارة.
 */
export function detectMinutesFromName(rawName: string): number | null {
  const name = toAsciiDigits(rawName);
  if (name.includes("45")) return 45;
  if (name.includes("60")) return 60;
  if (name.includes("ساعة") || name.includes("ساعه") || name.includes("ساعتها")) {
    if (name.includes("نص")) return 90;
    return 60;
  }
  if (name.includes("نص")) return 30;
  return null;
}
