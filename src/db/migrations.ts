/**
 * ترحيلات المخطط — كلها آمنة تتشغل أكتر من مرة (if not exists).
 * بتتطبق من /api/admin/sql بالوضع migrate وبمفتاح ADMIN_KEY.
 */
export const MIGRATIONS: { id: string; sql: string }[] = [
  { id: "001_report_fields", sql: `alter table session_reports add column if not exists report_type text default 'hifz'` },
  { id: "002_report_fields_json", sql: `alter table session_reports add column if not exists fields jsonb` },
  { id: "003_report_shared_at", sql: `alter table session_reports add column if not exists shared_at timestamptz` },
  { id: "004_report_shared_by", sql: `alter table session_reports add column if not exists shared_by_user_id integer` },
  { id: "005_session_moved_from", sql: `alter table sessions add column if not exists moved_from_id integer` },
  { id: "006_session_note", sql: `alter table sessions add column if not exists note text` },
  { id: "007_student_payment_mode", sql: `alter table students add column if not exists payment_mode text not null default 'prepaid'` },
  { id: "008_student_notes", sql: `alter table students add column if not exists notes text` },
  { id: "009_package_due_at", sql: `alter table packages add column if not exists due_at text` },
  { id: "010_payment_reversal", sql: `alter table package_payments add column if not exists reverses_payment_id integer` },
  { id: "011_payment_is_reversal", sql: `alter table package_payments add column if not exists is_reversal boolean not null default false` },
  {
    id: "012_teacher_adjustments",
    sql: `create table if not exists teacher_adjustments (
      id serial primary key,
      teacher_id integer not null,
      month text not null,
      kind text not null default 'gift',
      amount numeric(12,2) not null default 0,
      reason text,
      created_by_user_id integer,
      actor_name text,
      is_demo boolean not null default false,
      created_at timestamptz not null default now()
    )`,
  },
  {
    id: "013_schema_meta",
    sql: `create table if not exists schema_meta (key text primary key, value jsonb not null, updated_at timestamptz not null default now())`,
  },
  { id: "014_idx_sessions_date", sql: `create index if not exists idx_sessions_date on sessions (date)` },
  { id: "015_idx_sessions_student", sql: `create index if not exists idx_sessions_student on sessions (student_id)` },
  { id: "016_idx_sessions_teacher", sql: `create index if not exists idx_sessions_teacher on sessions (teacher_id)` },
  { id: "017_idx_packages_student", sql: `create index if not exists idx_packages_student on packages (student_id)` },
  { id: "018_idx_payments_package", sql: `create index if not exists idx_payments_package on package_payments (package_id)` },
  { id: "019_idx_reports_session", sql: `create index if not exists idx_reports_session on session_reports (session_id)` },
  { id: "020_idx_schedule_student", sql: `create index if not exists idx_schedule_student on student_schedules (student_id)` },
  { id: "021_idx_perm_user", sql: `create index if not exists idx_perm_user on role_permissions (user_id)` },
  {
    id: "022_settings_seed",
    sql: `insert into settings (key, value) values ('rules', '{"recordWindowHours":6,"closeAfterDays":1,"currency":"EGP"}'::jsonb)
          on conflict (key) do nothing`,
  },
  {
    id: "023_cleanup_demo",
    sql: `delete from session_reports where session_id in (select id from sessions where is_demo = true)`,
  },
  { id: "024_cleanup_demo_sessions", sql: `delete from sessions where is_demo = true` },
  { id: "025_cleanup_demo_payments", sql: `delete from package_payments where is_demo = true` },
  { id: "026_cleanup_demo_counters", sql: `delete from package_counters where package_id in (select id from packages where is_demo = true)` },
  { id: "027_cleanup_demo_packages", sql: `delete from packages where is_demo = true` },
  { id: "028_cleanup_demo_students", sql: `delete from students where is_demo = true` },
  { id: "029_cleanup_demo_parents", sql: `delete from parents where is_demo = true` },
  { id: "030_cleanup_demo_teachers", sql: `delete from teachers where is_demo = true` },
  { id: "031_cleanup_demo_trials", sql: `delete from trial_sessions where is_demo = true` },
  { id: "032_cleanup_demo_notifications", sql: `delete from notifications where is_demo = true` },
];
