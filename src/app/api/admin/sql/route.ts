import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { pool } from "@/db";
import { MIGRATIONS } from "@/db/migrations";
import { seedDemo, wipeDemo } from "@/lib/demo-data";

export const dynamic = "force-dynamic";

/** المفتاح في إعدادات الاستضافة، مش في الكود. لو مش متظبط، المسار مقفول خالص. */
function authorized(req: Request): boolean {
  const key = process.env.ADMIN_KEY;
  if (!key || key.length < 16) return false;
  const given = req.headers.get("x-admin-key") ?? "";
  if (given.length !== key.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(key));
}

export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "not_found" }, { status: 404 });

  let body: { mode?: string; sql?: string };
  try {
    body = (await req.json()) as { mode?: string; sql?: string };
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  if (body.mode === "migrate") {
    const applied: string[] = [];
    const failed: { id: string; error: string }[] = [];
    for (const m of MIGRATIONS) {
      try {
        await pool.query(m.sql);
        applied.push(m.id);
      } catch (e) {
        failed.push({ id: m.id, error: String((e as Error).message).slice(0, 200) });
      }
    }
    return NextResponse.json({ applied: applied.length, failed, ids: applied });
  }

  if (body.mode === "seed_demo") {
    const res = await seedDemo("verification");
    return NextResponse.json({ seeded: res });
  }
  if (body.mode === "wipe_demo") {
    await wipeDemo(null, "verification");
    return NextResponse.json({ wiped: true });
  }

  if (body.mode === "select") {
    const sql = String(body.sql ?? "").trim();
    if (!/^(select|with)\b/i.test(sql)) return NextResponse.json({ error: "select_only" }, { status: 400 });
    if (/\b(insert|update|delete|drop|alter|create|grant|truncate)\b/i.test(sql)) {
      return NextResponse.json({ error: "select_only" }, { status: 400 });
    }
    const res = await pool.query(sql);
    return NextResponse.json({ rows: res.rows, count: res.rowCount });
  }

  return NextResponse.json({ error: "unknown_mode" }, { status: 400 });
}
