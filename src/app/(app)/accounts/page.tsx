import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { rolePermissions, users } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { requirePage } from "@/lib/perm";
import { PAGES, GROUPS } from "@/lib/nav";
import { ROLE_LABEL } from "@/lib/format";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { createSupervisorAction, resetUserPasswordAction, savePermissionsAction, setUserStatusAction } from "@/actions/accounts";

export const dynamic = "force-dynamic";

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; saved?: string; login?: string; pw?: string }>;
}) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (!user) return null;
  await requirePage(user, "accounts");

  const people = await db.select().from(users).orderBy(asc(users.role), asc(users.name));
  const perms = await db.select().from(rolePermissions);
  const byUser = new Map<number, Map<string, { view: boolean; edit: boolean }>>();
  for (const p of perms) {
    const m = byUser.get(p.userId) ?? new Map();
    m.set(p.pageKey, { view: p.canView, edit: p.canEdit });
    byUser.set(p.userId, m);
  }

  const supervisors = people.filter((p) => p.role === "supervisor");
  const teachersAcc = people.filter((p) => p.role === "teacher");

  return (
    <div className="space-y-5">
      <PageHeader icon="🔐" title="الحسابات والصلاحيات" subtitle="المشرفين، حساب كل واحد، والصفحات اللي يشوفها ويعدّل فيها." />

      {sp.err ? <div className="rounded-2xl border border-danger/30 bg-danger-soft p-3 text-sm font-bold text-danger">{decodeURIComponent(sp.err)}</div> : null}
      {sp.saved ? <div className="rounded-2xl border border-ok/30 bg-ok-soft p-3 text-sm font-bold text-ok">اتحفظ</div> : null}
      {sp.login ? (
        <div className="rounded-2xl border border-warn/30 bg-warn-soft p-4 text-sm">
          <p className="font-bold text-warn">بيانات الدخول — تظهر مرة واحدة:</p>
          <p className="num mt-2 font-bold">{decodeURIComponent(sp.login)}</p>
          <p className="num font-bold">{decodeURIComponent(sp.pw ?? "")}</p>
        </div>
      ) : null}

      <Card title="إضافة مشرف">
        <form action={createSupervisorAction} className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm font-bold text-ink-2">الاسم<input name="name" required className="field mt-1" /></label>
          <label className="text-sm font-bold text-ink-2">الإيميل<input name="email" type="email" required className="field mt-1" /></label>
          <div className="flex items-end"><button className="btn btn-primary w-full">ضيف المشرف</button></div>
        </form>
      </Card>

      <Card title="المشرفون والصلاحيات">
        {supervisors.length === 0 ? (
          <EmptyState title="مفيش مشرفين" hint="ضيف مشرف من الفورم فوق، وبعدها اختار له الصفحات." icon="🔐" />
        ) : (
          <div className="space-y-4">
            {supervisors.map((s) => {
              const own = byUser.get(s.id) ?? new Map();
              return (
                <div key={s.id} className="rounded-2xl border border-line p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-brand">{s.name}</p>
                      <p className="num text-xs text-ink-3">{s.email}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Badge tone={s.status === "active" ? "ok" : "warn"}>{s.status === "active" ? "شغّال" : "موقوف"}</Badge>
                      <form action={resetUserPasswordAction}>
                        <input type="hidden" name="userId" value={s.id} />
                        <button className="btn btn-ghost !min-h-9 !px-2 !text-xs">باسورد جديد</button>
                      </form>
                      <form action={setUserStatusAction}>
                        <input type="hidden" name="userId" value={s.id} />
                        <input type="hidden" name="status" value={s.status === "active" ? "suspended" : "active"} />
                        <button className="btn btn-ghost !min-h-9 !px-2 !text-xs">{s.status === "active" ? "إيقاف" : "تفعيل"}</button>
                      </form>
                    </div>
                  </div>
                  <form action={savePermissionsAction}>
                    <input type="hidden" name="userId" value={s.id} />
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {GROUPS.map((g) => (
                        <div key={g} className="rounded-xl bg-paper-2 p-2">
                          <p className="mb-1 text-xs font-bold text-ink-3">{g}</p>
                          {PAGES.filter((p) => p.group === g).map((p) => {
                            const cur = own.get(p.key);
                            return (
                              <div key={p.key} className="flex items-center justify-between gap-2 py-0.5 text-xs">
                                <span className="font-bold text-ink-2">{p.label}</span>
                                <span className="flex gap-2">
                                  <label className="flex items-center gap-1">يشوف
                                    <input type="checkbox" name={`view_${p.key}`} defaultChecked={Boolean(cur?.view)} />
                                  </label>
                                  <label className="flex items-center gap-1">يعدّل
                                    <input type="checkbox" name={`edit_${p.key}`} defaultChecked={Boolean(cur?.edit)} />
                                  </label>
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                    <button className="btn btn-primary mt-3 !min-h-10 !text-sm">حفظ صلاحيات {s.name}</button>
                  </form>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card title="حسابات المعلمين">
        {teachersAcc.length === 0 ? (
          <EmptyState title="مفيش حسابات معلمين" hint="بتتعمل من صفحة المعلم." icon="🧑‍🏫" />
        ) : (
          <ul className="divide-y divide-line text-sm">
            {teachersAcc.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 py-2">
                <span className="font-bold text-brand">{t.name}</span>
                <span className="num text-xs text-ink-3">{t.email}</span>
                <Badge tone={t.status === "active" ? "ok" : "warn"}>{t.status === "active" ? "شغّال" : "موقوف"}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
