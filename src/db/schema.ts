import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * ملاحظات مهمة على المخطط:
 * - كل الفلوس محفوظة كنص رقمي بدقة خانتين (numeric 12,2) وبتتقرا بمساعد toNum().
 * - كل التواريخ والأوقات محفوظة كنص بصيغة YYYY-MM-DD و HH:MM بتوقيت مصر (أفريقيا/القاهرة)
 *   عشان ما نقعش في مشاكل فرق التوقيت بين السيرفر والمتصفح.
 * - الشهر بصيغة YYYY-MM.
 * - مفيش حاجة بتتمسح نهائيًا من الفلوس — التصحيح بقيد عكسي في ledger_entries.
 */

/* ============ الحسابات ============ */

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    role: text("role").notNull(), // manager | supervisor | teacher | parent
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    passwordHash: text("password_hash").notNull(),
    status: text("status").notNull().default("active"), // active | suspended | disabled
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_email_unique").on(t.email),
    uniqueIndex("users_phone_unique").on(t.phone),
  ],
);

export const invitations = pgTable("invitations", {
  id: serial("id").primaryKey(),
  role: text("role").notNull(),
  token: text("token").notNull(),
  label: text("label"), // لمن؟ مثال: اسم المعلم المتوقع
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usesLeft: integer("uses_left").notNull().default(1),
  createdByUserId: integer("created_by_user_id"),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const passwordResets = pgTable("password_resets", {
  id: serial("id").primaryKey(),
  token: text("token").notNull(),
  userId: integer("user_id"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdByUserId: integer("created_by_user_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** صلاحيات المشرف: صفحة × فعل */
export const rolePermissions = pgTable("role_permissions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  pageKey: text("page_key").notNull(),
  canView: boolean("can_view").notNull().default(false),
  canEdit: boolean("can_edit").notNull().default(false),
});

/* ============ المعلمون ============ */

export const teachers = pgTable("teachers", {
  id: serial("id").primaryKey(),
  userId: integer("user_id"),
  name: text("name").notNull(),
  scope: text("scope").notNull().default("all"), // boys | girls | all
  zoomUrl: text("zoom_url"),
  meetUrl: text("meet_url"),
  sheetUrl: text("sheet_url"),
  status: text("status").notNull().default("active"), // active | suspended | disabled
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** أجر الساعة لكل معلم لكل شهر (بيختلف من شهر لشهر) */
export const teacherMonthlyRates = pgTable("teacher_monthly_rates", {
  id: serial("id").primaryKey(),
  teacherId: integer("teacher_id").notNull(),
  month: text("month").notNull(),
  hourlyRate: numeric("hourly_rate", { precision: 12, scale: 2 }).notNull().default("0"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ============ أولياء الأمور والطلاب ============ */

export const parents = pgTable("parents", {
  id: serial("id").primaryKey(),
  userId: integer("user_id"),
  name: text("name").notNull(),
  phone: text("phone"),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const students = pgTable("students", {
  id: serial("id").primaryKey(),
  teacherId: integer("teacher_id"),
  parentId: integer("parent_id"),
  name: text("name").notNull(),
  /** نص الميعاد زي ما هو في الشيت: «الأحد - الثلاثاء 8.30» */
  scheduleText: text("schedule_text"),
  sessionMinutes: integer("session_minutes").notNull().default(30),
  hourlyRate: numeric("hourly_rate", { precision: 12, scale: 2 }).notNull().default("0"),
  timezone: text("timezone").notNull().default("Africa/Cairo"),
  /** شغّال | موقوف | معطّل */
  status: text("status").notNull().default("active"),
  /** مقدم | مؤخر — الوضع الثابت للطالب */
  paymentMode: text("payment_mode").notNull().default("prepaid"),
  notes: text("notes"),
  isDemo: boolean("is_demo").notNull().default(false),
  /** أرقام آخر شهر من شيت المعلم — نحفظها زي ما هي للمراجعة */
  lastSheetStats: jsonb("last_sheet_stats"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** مواعيد الطالب الأسبوعية — بالتاريخ من يومها عشان التعديل ما يمسحش التاريخ القديم */
export const studentSchedules = pgTable("student_schedules", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id").notNull(),
  weekday: integer("weekday").notNull(), // 0 = الأحد … 6 = السبت
  startTime: text("start_time").notNull(), // HH:MM
  minutes: integer("minutes").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ============ الباقات والفلوس ============ */

export const packages = pgTable("packages", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id").notNull(),
  month: text("month").notNull(),
  sessionsCount: integer("sessions_count").notNull().default(0),
  /** سعر الباقة كله — لو فاضي فالإجماليات بتبقى صفر (زي الواقع الحالي) */
  price: numeric("price", { precision: 12, scale: 2 }).notNull().default("0"),
  /** open | closed */
  status: text("status").notNull().default("open"),
  /** prepaid (مقدم) | postpaid (مؤخر) | late (متأخر) — مجمّدة وقت الدفع */
  paymentStatus: text("payment_status").notNull().default("postpaid"),
  /** تاريخ استحقاق الباقة (نص YYYY-MM-DD) — بيتحسب من آخر حصة */
  dueAt: text("due_at"),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** عدّاد الباقة: المرحّل من الشهر اللي فات والمستهلك */
export const packageCounters = pgTable("package_counters", {
  id: serial("id").primaryKey(),
  packageId: integer("package_id").notNull(),
  carriedIn: integer("carried_in").notNull().default(0),
  consumed: integer("consumed").notNull().default(0),
});

export const packagePayments = pgTable("package_payments", {
  id: serial("id").primaryKey(),
  packageId: integer("package_id").notNull(),
  studentId: integer("student_id").notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull().default("0"),
  /** cash | vodafone | instapay | other */
  method: text("method").notNull().default("cash"),
  paidAt: text("paid_at").notNull(),
  note: text("note"),
  /** القيد العكسي: بيشاور على الدفعة الأصلية */
  reversesPaymentId: integer("reverses_payment_id"),
  isReversal: boolean("is_reversal").notNull().default(false),
  createdByUserId: integer("created_by_user_id"),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** سجل القيود المالية — مفيش مسح، التصحيح بقيد عكسي */
export const ledgerEntries = pgTable("ledger_entries", {
  id: serial("id").primaryKey(),
  /** charge (تحميل) | payment (دفعة) | reversal (عكسي) | adjustment (تصحيح) */
  entryType: text("entry_type").notNull(),
  subjectType: text("subject_type").notNull(), // student | package | teacher | trial
  subjectId: integer("subject_id"),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull().default("0"),
  direction: text("direction").notNull().default("credit"), // credit | debit
  reason: text("reason"),
  refType: text("ref_type"),
  refId: integer("ref_id"),
  createdByUserId: integer("created_by_user_id"),
  actorName: text("actor_name"),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ============ الحصص ============ */

export const sessions = pgTable("sessions", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id").notNull(),
  teacherId: integer("teacher_id").notNull(),
  date: text("date").notNull(), // YYYY-MM-DD
  startTime: text("start_time").notNull(), // HH:MM
  minutes: integer("minutes").notNull(),
  /** scheduled | done | excused_absent | absent | postponed | cancelled */
  status: text("status").notNull().default("scheduled"),
  /** platform | import | demo */
  source: text("source").notNull().default("platform"),
  /** الحصة الأصلية لو دي حصة منقولة (نقل) */
  movedFromId: integer("moved_from_id"),
  /** ملاحظة الإدارة على الحصة */
  note: text("note"),
  countedAt: timestamp("counted_at", { withTimezone: true }), // اللحظة اللي اتحسبت فيها بعد المشاركة
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessionReports = pgTable("session_reports", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").notNull(),
  /** present | excused_absent | absent | postponed */
  attendance: text("attendance").notNull(),
  actualMinutes: integer("actual_minutes"),
  notes: text("notes"),
  /** hifz | foundation — نوع التقرير */
  reportType: text("report_type").default("hifz"),
  /** حقول التقرير النصية: تسميع، مراجعة، ما تم حفظه، التجويد… */
  fields: jsonb("fields"),
  /** لحظة الضغط على «شارك على واتساب» — بيها الحصة بتتحسب */
  sharedAt: timestamp("shared_at", { withTimezone: true }),
  sharedByUserId: integer("shared_by_user_id"),
  createdByUserId: integer("created_by_user_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const trialSessions = pgTable("trial_sessions", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id"),
  studentName: text("student_name").notNull(),
  teacherId: integer("teacher_id").notNull(),
  minutes: integer("minutes").notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull().default("0"),
  date: text("date").notNull(),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ============ الشيت (نسخة للقراءة) ============ */

export const sheetExports = pgTable("sheet_exports", {
  id: serial("id").primaryKey(),
  teacherId: integer("teacher_id").notNull(),
  month: text("month").notNull(),
  format: text("format").notNull().default("csv"),
  createdByUserId: integer("created_by_user_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ============ الحوكمة: لوج، إشعارات، ملاحظات، إعدادات ============ */

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  actorUserId: integer("actor_user_id"),
  actorName: text("actor_name"),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: integer("entity_id"),
  before: jsonb("before"),
  after: jsonb("after"),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  userId: integer("user_id"),
  audienceRole: text("audience_role"),
  title: text("title").notNull(),
  body: text("body"),
  /** info | warning | danger */
  level: text("level").notNull().default("info"),
  readAt: timestamp("read_at", { withTimezone: true }),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const parentNotes = pgTable("parent_notes", {
  id: serial("id").primaryKey(),
  parentUserId: integer("parent_user_id"),
  studentId: integer("student_id"),
  body: text("body").notNull(),
  status: text("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ============ الباك أب والاستيراد ============ */

export const backups = pgTable("backups", {
  id: serial("id").primaryKey(),
  /** auto_daily | manual */
  kind: text("kind").notNull().default("manual"),
  payload: jsonb("payload").notNull(),
  tablesCount: integer("tables_count").notNull().default(0),
  recordsCount: integer("records_count").notNull().default(0),
  sizeBytes: integer("size_bytes").notNull().default(0),
  createdByUserId: integer("created_by_user_id"),
  actorName: text("actor_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const importBatches = pgTable("import_batches", {
  id: serial("id").primaryKey(),
  /** teachers | students */
  kind: text("kind").notNull(),
  fileName: text("file_name").notNull(),
  totalRows: integer("total_rows").notNull().default(0),
  validRows: integer("valid_rows").notNull().default(0),
  errorRows: integer("error_rows").notNull().default(0),
  /** pending_review | committed | rejected */
  status: text("status").notNull().default("pending_review"),
  payload: jsonb("payload").notNull(),
  errors: jsonb("errors"),
  createdByUserId: integer("created_by_user_id"),
  actorName: text("actor_name"),
  committedAt: timestamp("committed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ============ إضافات المنصة الكاملة ============ */

/** هدايا وخصومات المعلم — مبالغ مالية بتتضاف أو تتخصم من أجر الشهر */
export const teacherAdjustments = pgTable("teacher_adjustments", {
  id: serial("id").primaryKey(),
  teacherId: integer("teacher_id").notNull(),
  month: text("month").notNull(),
  /** gift (هدية) | deduction (خصم) */
  kind: text("kind").notNull().default("gift"),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull().default("0"),
  reason: text("reason"),
  createdByUserId: integer("created_by_user_id"),
  actorName: text("actor_name"),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** إصدار المخطط — بيتسجل عشان نعرف الترحيلات اللي اتطبقت */
export const schemaMeta = pgTable("schema_meta", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
