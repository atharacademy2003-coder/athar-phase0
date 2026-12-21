import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { parents, sessionReports, sessions, students, teachers } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { sessionAccess } from "@/lib/session-access";
import { Badge, Card, PageHeader } from "@/components/ui";
import { dateLabel, timeLabel, SESSION_STATUS_LABEL } from "@/lib/format";
import { ATTENDANCE_LABEL, REPORT_FIELDS, REPORT_TYPES, type ReportType } from "@/lib/reports";
import { moveSessionAction, saveReportAction, shareReportAction, undoShareAction, cancelSessionAction, sessionMessage } from "@/actions/sessions";
import { CopyButton } from "@/components/CopyButton";

export const dynamic = "force-dynamic";

const ATTENDANCE_OPTIONS = [
  { key: "present", label: "حضر", icon: "✅", tone: "ok" },
  { key: "absent", label: "غياب بدون عذر", icon: "❌", tone: "danger" },
  { key: "excused_absent", label: "غياب بعذر", icon: "🙏", tone: "neutral" },
  { key: "postponed", label: "تأجيل", icon: "🔁", tone: "warn" },
];

export default async function SessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; shared?: string; moved?: string; undone?: string; err?: string; type?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;

  const sessionId = Number(id);
  if (!Number.isInteger(sessionId)) notFound();

  const rows = await db
    .select({
      s: sessions,
      studentName: students.name,
      studentMinutes: students.sessionMinutes,
      teacherName: teachers.name,
      teacherZoom: teachers.zoomUrl,
      teacherMeet: teachers.meetUrl,
      parentPhone: parents.phone,
      parentName: parents.name,
      studentId: students.id,
    })
    .from(sessions)
    .leftJoin(students, eq(students.id, sessions.studentId))
    .leftJoin(teachers, eq(teachers.id, sessions.teacherId))
    .leftJoin(parents, eq(parents.id, students.parentId))
    .where(eq(sessions.id, sessionId))
    .limit(1);
  const row = rows[0];
  if (!row) notFound();

  const rep = await db.select().from(sessionReports).where(eq(sessionReports.sessionId, sessionId)).limit(1);
  const report = rep[0];
  const access = await sessionAccess(user, row.s, { hasSharedReport: Boolean(report?.sharedAt) });
  const msg = await sessionMessage(sessionId);

  const type = ((sp.type ?? report?.reportType ?? "hifz") === "foundation" ? "foundation" : "hifz") as ReportType;
  const fields = (report?.fields as Record<string, string> | null) ?? {};
  const isManager = user.role === "manager";
  const shared = Boolean(report?.sharedAt);
  const meetingUrl = row.teacherZoom || row.teacherMeet || null;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link href={user.role === "teacher" ? "/my-sessions" : "/sessions"} className="text-sm font-bold text-ink-2">
          ← رجوع
        </Link>
        {row.s.movedFromId ? <Badge tone="warn">حصة منقولة</Badge> : null}
      </div>

      <PageHeader
        icon="📚"
        title={row.studentName ?? "حصة"}
        subtitle={`${dateLabel(row.s.date)} · ${timeLabel(row.s.startTime)} · ${row.s.minutes} دقيقة · ${row.teacherName ?? ""}`}
        action={
          <div className="flex flex-wrap gap-2">
            {meetingUrl && !shared ? (
              <a href={meetingUrl} target="_blank" rel="noreferrer" className="btn btn-primary">
                🎥 دخول الحصة
              </a>
            ) : null}
            {row.s.countedAt ? <Badge tone="ok">اتحسبت في الباقة</Badge> : <Badge tone="warn">لسه ما اتحسبتش</Badge>}
          </div>
        }
      />

      {sp.err ? <div className="rounded-2xl border border-danger/30 bg-danger-soft p-4 text-sm font-bold text-danger">{decodeURIComponent(sp.err)}</div> : null}
      {sp.moved ? <div className="rounded-2xl border border-ok/30 bg-ok-soft p-4 text-sm font-bold text-ok">✅ الحصة ات نقلت، ودي الحصة الجديدة.</div> : null}
      {sp.undone ? <div className="rounded-2xl border border-warn/30 bg-warn-soft p-4 text-sm font-bold text-warn">↩️ اتلغى احتساب الحصة.</div> : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {shared ? (
            <Card title="التقرير (اتشارك — مينفعش يتعدل)">
              <div className="space-y-2 text-sm">
                <p className="font-bold text-brand">
                  الحضور: {ATTENDANCE_LABEL[report?.attendance ?? "present"]}
                </p>
                {(REPORT_FIELDS[type] ?? []).map((f) => {
                  const v = fields[f.key];
                  if (!v) return null;
                  return (
                    <p key={f.key}>
                      <span className="font-bold text-ink-2">{f.label}: </span>
                      {v}
                    </p>
                  );
                })}
                {report?.notes ? <p className="text-ink-2">ملاحظات: {report.notes}</p> : null}
              </div>
              <div className="mt-4 whitespace-pre-wrap rounded-2xl bg-paper-2 p-4 text-sm leading-7">{msg.text}</div>
              <div className="mt-4 flex flex-wrap gap-2">
                {msg.waUrl ? (
                  <a href={msg.waUrl} target="_blank" rel="noreferrer" className="btn btn-gold">📲 افتح واتساب تاني</a>
                ) : null}
                <CopyButton text={msg.text} />
                {isManager ? (
                  <form action={undoShareAction}>
                    <input type="hidden" name="sessionId" value={sessionId} />
                    <button className="btn btn-ghost !text-danger">↩️ إلغاء الاحتساب</button>
                  </form>
                ) : null}
              </div>
            </Card>
          ) : !access.canEdit ? (
            <Card title="الحصة مقفولة">
              <p className="text-sm text-ink-2">{access.reason}</p>
            </Card>
          ) : (
            <Card
              title={report ? "تعديل التقرير" : "تسجيل الحصة"}
              hint="اكتب الحضور والتقرير، وبعد الحفظ هيظهر زر «شارك على واتساب» — الحصة ما بتتحسبش غير لما تدوس عليه."
            >
              <div className="mb-4 flex gap-2">
                {REPORT_TYPES.map((t) => (
                  <Link
                    key={t.key}
                    href={`/sessions/${sessionId}?type=${t.key}`}
                    className={`rounded-xl px-3 py-2 text-sm font-bold ${type === t.key ? "bg-brand text-white" : "bg-paper-2 text-ink-2"}`}
                  >
                    {t.label}
                  </Link>
                ))}
              </div>
              <form action={saveReportAction} className="space-y-4">
                <input type="hidden" name="sessionId" value={sessionId} />
                <input type="hidden" name="reportType" value={type} />
                <fieldset>
                  <legend className="mb-2 text-sm font-bold text-ink-2">الحضور</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {ATTENDANCE_OPTIONS.map((o) => (
                      <label
                        key={o.key}
                        className="flex cursor-pointer items-center gap-2 rounded-2xl border border-line bg-white px-3 py-3 text-sm font-bold has-[:checked]:border-brand has-[:checked]:bg-brand-soft"
                      >
                        <input type="radio" name="attendance" value={o.key} defaultChecked={(report?.attendance ?? "present") === o.key} />
                        <span aria-hidden>{o.icon}</span>
                        {o.label}
                      </label>
                    ))}
                  </div>
                </fieldset>

                {(REPORT_FIELDS[type] ?? []).map((f) => (
                  <label key={f.key} className="block text-sm font-bold text-ink-2">
                    {f.label}
                    <textarea
                      name={`f_${f.key}`}
                      defaultValue={fields[f.key] ?? ""}
                      rows={2}
                      placeholder={f.hint ?? ""}
                      className="field mt-1 !min-h-[64px]"
                    />
                  </label>
                ))}

                <label className="block text-sm font-bold text-ink-2">
                  ملاحظات داخلية (مش بتتبعت)
                  <textarea name="notes" defaultValue={report?.notes ?? ""} rows={2} className="field mt-1 !min-h-[56px]" />
                </label>

                <button type="submit" className="btn btn-primary w-full">💾 احفظ التقرير</button>
              </form>
            </Card>
          )}

          {sp.saved && !shared && access.canEdit ? (
            <Card title="التقرير جاهز — ابعته لولي الأمر" hint="دوس الزر الأخضر: بيفتح واتساب بالرسالة جاهزة، والحصة بتتحسب في الباقة وفي أجر المعلم.">
              <div className="whitespace-pre-wrap rounded-2xl bg-paper-2 p-4 text-sm leading-7">{msg.text}</div>
              <div className="mt-4 flex flex-wrap gap-2">
                <form action={shareReportAction}>
                  <input type="hidden" name="sessionId" value={sessionId} />
                  <button className="btn btn-gold">📲 شارك على واتساب واحسب الحصة</button>
                </form>
                <CopyButton text={msg.text} />
              </div>
              {!msg.waUrl ? (
                <p className="mt-2 text-xs text-danger">مفيش رقم واتساب مسجل لولي الأمر — انسخ النص وابعته، أو سجّل الرقم من صفحة الطالب.</p>
              ) : null}
            </Card>
          ) : null}
        </div>

        <div className="space-y-5">
          <Card title="بيانات الحصة">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-2"><dt className="text-ink-2">الطالب</dt><dd className="font-bold">{row.studentName ?? "—"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-2">المعلم</dt><dd className="font-bold">{row.teacherName ?? "—"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-2">التاريخ</dt><dd className="num font-bold">{row.s.date}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-2">الميعاد</dt><dd className="num font-bold">{timeLabel(row.s.startTime)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-2">المدة</dt><dd className="num font-bold">{row.s.minutes} د</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-2">الحالة</dt><dd className="font-bold">{SESSION_STATUS_LABEL[row.s.status] ?? row.s.status}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-2">ولي الأمر</dt><dd className="font-bold">{row.parentName ?? "—"} {row.parentPhone ? <span className="num text-xs text-ink-3">{row.parentPhone}</span> : null}</dd></div>
            </dl>
          </Card>

          {access.canEdit && !shared ? (
            <Card title="نقل الحصة" hint="الحصة الأصلية بتفضل ظاهرة «منقولة» بلون أحمر، والجديدة بتبقى عادية.">
              <form action={moveSessionAction} className="space-y-3">
                <input type="hidden" name="sessionId" value={sessionId} />
                <label className="block text-sm font-bold text-ink-2">
                  التاريخ الجديد
                  <input type="date" name="newDate" required className="field mt-1" />
                </label>
                <label className="block text-sm font-bold text-ink-2">
                  الميعاد الجديد
                  <input type="time" name="newTime" required defaultValue={row.s.startTime} className="field mt-1" />
                </label>
                <label className="block text-sm font-bold text-ink-2">
                  السبب
                  <input type="text" name="reason" placeholder="اعتذار ولي الأمر…" className="field mt-1" />
                </label>
                <button className="btn btn-ghost w-full">🔁 انقل الحصة</button>
              </form>
            </Card>
          ) : null}

          {isManager && row.s.status !== "cancelled" && !row.s.countedAt ? (
            <form action={cancelSessionAction}>
              <input type="hidden" name="sessionId" value={sessionId} />
              <button className="btn btn-ghost w-full !text-danger">إلغاء الحصة</button>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}
