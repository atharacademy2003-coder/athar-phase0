import crypto from "node:crypto";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { sessions, students, teachers } from "@/db/schema";
import { financeSnapshot } from "@/lib/queries";
import { currentMonthEgypt } from "@/lib/format";

export const dynamic = "force-dynamic";

/** الشيت بيسحب من هنا. المفتاح في إعدادات الاستضافة، مش في الكود. */
function authorized(token: string | null): boolean {
  const key = process.env.SHEET_FEED_TOKEN;
  if (!key || key.length < 16 || !token || token.length !== key.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(key));
  } catch {
    return false;
  }
}

const DAY_LETTER: Record<number, string> = { 0: "ح", 1: "ن", 2: "ث", 3: "ر", 4: "خ", 5: "ج", 6: "س" };

function cellOf(status: string, minutes: number, counted: boolean): string {
  if (status === "excused_absent") return "ع";
  if (status === "postponed") return "ن";
  if (status === "cancelled") return "";
  if (status === "absent") return "غ";
  if (status === "done") return counted ? String(minutes) : `${minutes}*`;
  return "";
}

function csv(rows: (string | number)[][]): string {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\n");
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!authorized(url.searchParams.get("token"))) {
    return new Response("not_found", { status: 404 });
  }

  const month = url.searchParams.get("month") ?? currentMonthEgypt();
  if (!/^\d{4}-\d{2}$/.test(month)) return new Response("bad_month", { status: 400 });
  const teacherParam = url.searchParams.get("teacher");

  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const start = `${month}-01`;
  const end = `${month}-${String(daysInMonth).padStart(2, "0")}`;

  /* ---------- قائمة المعلمين (الشيت بيعمل منها تبويب لكل معلم) ---------- */
  if (url.searchParams.get("mode") === "teachers") {
    const list = await db
      .select({ id: teachers.id, name: teachers.name })
      .from(teachers)
      .where(eq(teachers.status, "active"))
      .orderBy(asc(teachers.name));
    return Response.json(list, { headers: { "cache-control": "no-store" } });
  }

  const finance = await financeSnapshot();

  /* ---------- ملخص ---------- */
  if (!teacherParam) {
    const rows: (string | number)[][] = [
      ["الطالب", "المعلم", "الشهر", "حالة الباقة", "المتبقي", "الدفع", "متأخر (يوم)", "المستحق (ج.م)"],
    ];
    const today = new Date().toISOString().slice(0, 10);
    for (const s of finance.filter((x) => x.status !== "disabled")) {
      const p = s.packages[s.packages.length - 1];
      if (!p) {
        rows.push([s.name, s.teacherName, "—", "بدون باقة", 0, "—", 0, 0]);
        continue;
      }
      const late = p.lastDate && s.dueNow ? Math.max(0, Math.round((Date.parse(today) - Date.parse(p.lastDate)) / 86400000)) : 0;
      rows.push([
        s.name,
        s.teacherName,
        p.month,
        p.stage === "ended" ? "انتهت" : p.stage === "verge" ? "على وشك" : p.stage === "begun" ? "بدأ" : "—",
        p.remaining,
        p.paid === "paid" ? "مدفوع" : p.paid === "partial" ? "جزئي" : "مش مدفوع",
        late,
        Math.max(0, Math.round((s.totalPrice - s.totalPaid) * 100) / 100),
      ]);
    }
    return new Response(csv(rows), {
      headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "no-store" },
    });
  }

  /* ---------- شيت معلم ---------- */
  const teacherId = Number(teacherParam);
  const teacher = (await db.select().from(teachers).where(eq(teachers.id, teacherId)).limit(1))[0];
  if (!teacher) return new Response("no_teacher", { status: 404 });

  const kids = await db
    .select({ id: students.id, name: students.name })
    .from(students)
    .where(and(eq(students.teacherId, teacherId), eq(students.status, "active")))
    .orderBy(asc(students.name));

  const sessionRows = await db
    .select({
      studentId: sessions.studentId,
      date: sessions.date,
      minutes: sessions.minutes,
      status: sessions.status,
      countedAt: sessions.countedAt,
    })
    .from(sessions)
    .where(and(eq(sessions.teacherId, teacherId), gte(sessions.date, start), lte(sessions.date, end)));

  const grid = new Map<string, string>();
  for (const s of sessionRows) {
    const text = cellOf(s.status, s.minutes, Boolean(s.countedAt));
    if (text) grid.set(`${s.studentId}|${s.date}`, text);
  }

  const header: (string | number)[] = ["الطالب"];
  for (let d = 1; d <= daysInMonth; d += 1) {
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    header.push(`${d} ${DAY_LETTER[wd]}`);
  }
  header.push("المرحّل", "حصص الشهر", "المستهلك", "الباقي", "الدفع");

  const rows: (string | number)[][] = [header];
  const mine = finance.filter((s) => s.teacherId === teacherId);
  for (const k of kids) {
    const p = mine.find((s) => s.id === k.id)?.packages.find((x) => x.month === month) ?? mine.find((s) => s.id === k.id)?.packages.slice(-1)[0];
    const line: (string | number)[] = [k.name];
    for (let d = 1; d <= daysInMonth; d += 1) {
      const date = `${month}-${String(d).padStart(2, "0")}`;
      line.push(grid.get(`${k.id}|${date}`) ?? "");
    }
    line.push(p?.carriedIn ?? 0, p?.sessionsCount ?? 0, p?.consumed ?? 0, p?.remaining ?? 0, p ? (p.paid === "paid" ? "مدفوع" : p.paid === "partial" ? "جزئي" : "مش مدفوع") : "—");
    rows.push(line);
  }

  return new Response(csv(rows), {
    headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "no-store" },
  });
}
