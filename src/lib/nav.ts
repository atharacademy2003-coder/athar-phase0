/**
 * قايمة الصفحات + الصلاحيات (صفحة × فعل).
 * الترتيب هنا هو ترتيب الشغل اليومي: الحصص الأول، بعده التقارير، بعده الفلوس.
 */

export type PageKey =
  | "dashboard"
  | "mysessions"
  | "sessions"
  | "reports"
  | "due"
  | "students"
  | "teachers"
  | "parents"
  | "packages"
  | "finance"
  | "finance2"
  | "accountsgrid"
  | "wages"
  | "sheet"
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
  /** تظهر في شريط الموبايل السفلي */
  primary?: boolean;
};

export const PAGES: PageDef[] = [
  { key: "dashboard", label: "لوحة اليوم", href: "/dashboard", icon: "🏠", defaultForSupervisor: true, group: "الأساس", primary: true },
  { key: "mysessions", label: "حصصي", href: "/my-sessions", icon: "📚", defaultForSupervisor: false, group: "الأساس" },
  { key: "sessions", label: "الحصص", href: "/sessions", icon: "📅", defaultForSupervisor: true, group: "الأساس", primary: true },
  { key: "reports", label: "التقارير", href: "/reports", icon: "📝", defaultForSupervisor: true, group: "الأساس" },
  { key: "due", label: "مين يدفع دلوقتي", href: "/due", icon: "🚨", defaultForSupervisor: true, group: "الأساس", primary: true },
  { key: "students", label: "الطلاب", href: "/students", icon: "🧑‍🎓", defaultForSupervisor: true, group: "الأشخاص", primary: true },
  { key: "teachers", label: "المعلمون", href: "/teachers", icon: "🧑‍🏫", defaultForSupervisor: true, group: "الأشخاص" },
  { key: "parents", label: "أولياء الأمور", href: "/parents", icon: "👨‍👩‍👦", defaultForSupervisor: false, group: "الأشخاص" },
  { key: "packages", label: "الباقات", href: "/packages", icon: "📦", defaultForSupervisor: true, group: "الفلوس" },
  { key: "finance", label: "مالية الطلاب ١", href: "/finance", icon: "💰", defaultForSupervisor: false, group: "الفلوس" },
  { key: "finance2", label: "مالية الطلاب ٢", href: "/finance2", icon: "🧮", defaultForSupervisor: false, group: "الفلوس", primary: true },
  { key: "accountsgrid", label: "حسابات الطلاب", href: "/accounts-grid", icon: "🗂️", defaultForSupervisor: false, group: "الفلوس" },
  { key: "wages", label: "أجور المعلمين", href: "/wages", icon: "🧾", defaultForSupervisor: false, group: "الفلوس" },
  { key: "sheet", label: "الشيت (نسخة للقراءة)", href: "/sheet", icon: "📄", defaultForSupervisor: false, group: "الإدارة" },
  { key: "accounts", label: "الحسابات والصلاحيات", href: "/accounts", icon: "🔐", defaultForSupervisor: false, group: "الإدارة" },
  { key: "import", label: "استيراد الداتا", href: "/import", icon: "📥", defaultForSupervisor: false, group: "الإدارة" },
  { key: "backup", label: "الباك أب", href: "/backup", icon: "🛡️", defaultForSupervisor: false, group: "الإدارة" },
  { key: "log", label: "سجل الحركات", href: "/log", icon: "📜", defaultForSupervisor: false, group: "الإدارة" },
  { key: "settings", label: "الإعدادات", href: "/settings", icon: "⚙️", defaultForSupervisor: false, group: "الإدارة" },
];

export function pageDef(key: PageKey): PageDef | undefined {
  return PAGES.find((p) => p.key === key);
}

export const GROUPS: PageDef["group"][] = ["الأساس", "الأشخاص", "الفلوس", "الإدارة"];

/** الصفحات اللي اتبنت فعلًا — الباقي مش بيتعرض في القايمة لحد ما يتبني (مفيش لينك مكسور) */
export const BUILT: PageKey[] = [
  "dashboard",
  "mysessions",
  "sessions",
  "students",
  "teachers",
  "finance",
  "finance2",
  "accountsgrid",
  "due",
  "wages",
  "import",
  "backup",
  "log",
  "settings",
];
