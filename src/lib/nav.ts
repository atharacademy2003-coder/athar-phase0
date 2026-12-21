/**
 * قايمة الصفحات + الصلاحيات (صفحة × فعل)
 * دي أساس المصفوفة اللي هتتفرض على مستوى قاعدة البيانات في المرحلة 1.
 */

export type PageKey =
  | "dashboard"
  | "students"
  | "teachers"
  | "parents"
  | "sessions"
  | "packages"
  | "finance"
  | "wages"
  | "reports"
  | "accounts"
  | "import"
  | "backup"
  | "log"
  | "settings";

export type PageDef = {
  key: PageKey;
  label: string;
  href: string;
  icon: string;
  /** المشرف يشوفها افتراضيًا؟ */
  defaultForSupervisor: boolean;
  group: "الأساس" | "الأشخاص" | "الفلوس" | "الإدارة";
};

export const PAGES: PageDef[] = [
  { key: "dashboard", label: "لوحة اليوم", href: "/dashboard", icon: "🏠", defaultForSupervisor: true, group: "الأساس" },
  { key: "sessions", label: "الحصص", href: "/sessions", icon: "📚", defaultForSupervisor: true, group: "الأساس" },
  { key: "students", label: "الطلاب", href: "/students", icon: "🧑‍🎓", defaultForSupervisor: true, group: "الأشخاص" },
  { key: "teachers", label: "المعلمون", href: "/teachers", icon: "🧑‍🏫", defaultForSupervisor: true, group: "الأشخاص" },
  { key: "parents", label: "أولياء الأمور", href: "/parents", icon: "👨‍👩‍👦", defaultForSupervisor: false, group: "الأشخاص" },
  { key: "packages", label: "الباقات", href: "/packages", icon: "📦", defaultForSupervisor: true, group: "الفلوس" },
  { key: "finance", label: "مالية الطلاب", href: "/finance", icon: "💰", defaultForSupervisor: false, group: "الفلوس" },
  { key: "wages", label: "أجور المعلمين", href: "/wages", icon: "🧾", defaultForSupervisor: false, group: "الفلوس" },
  { key: "reports", label: "التقارير", href: "/reports", icon: "📊", defaultForSupervisor: true, group: "الفلوس" },
  { key: "accounts", label: "الحسابات", href: "/accounts", icon: "🔐", defaultForSupervisor: false, group: "الإدارة" },
  { key: "import", label: "استيراد الداتا", href: "/import", icon: "📥", defaultForSupervisor: false, group: "الإدارة" },
  { key: "backup", label: "الباك أب", href: "/backup", icon: "🛡️", defaultForSupervisor: false, group: "الإدارة" },
  { key: "log", label: "سجل الحركات", href: "/log", icon: "📜", defaultForSupervisor: false, group: "الإدارة" },
  { key: "settings", label: "الإعدادات", href: "/settings", icon: "⚙️", defaultForSupervisor: false, group: "الإدارة" },
];

export function pageDef(key: PageKey): PageDef | undefined {
  return PAGES.find((p) => p.key === key);
}

/** المرحلة 0: الصفحات الموجودة فعلًا. الباقي هيبان «قريبًا» من غير لينك. */
export const PHASE0_READY: PageKey[] = [
  "dashboard",
  "import",
  "backup",
  "log",
  "settings",
  "students",
  "teachers",
];
