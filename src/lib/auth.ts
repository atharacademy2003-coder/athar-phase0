import crypto from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";

const COOKIE_NAME = "athar_session";

function secret(): string {
  return process.env.SESSION_SECRET || "athar-dev-only-not-a-real-secret";
}

/* ---------- الباسورد ---------- */

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hash] = parts;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

/* ---------- الجلسة (كوكي موقّع HttpOnly) ---------- */

type SessionPayload = { uid: number; role: string; iat: number };

function b64url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function signValue(value: string): string {
  return crypto.createHmac("sha256", secret()).update(value).digest("base64url");
}

export async function createSession(userId: number, role: string): Promise<void> {
  const payload: SessionPayload = { uid: userId, role, iat: Date.now() };
  const body = b64url(JSON.stringify(payload));
  const value = `${body}.${signValue(body)}`;
  const store = await cookies();
  store.set(COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

export type SessionUser = {
  id: number;
  role: string;
  name: string;
  email: string | null;
  phone: string | null;
};

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const raw = store.get(COOKIE_NAME)?.value;
  if (!raw) return null;
  const [body, sig] = raw.split(".");
  if (!body || !sig) return null;
  const expected = signValue(body);
  if (
    expected.length !== sig.length ||
    !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))
  ) {
    return null;
  }
  let payload: SessionPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
  } catch {
    return null;
  }
  // صلاحية الجلسة 30 يوم
  if (!payload?.uid || Date.now() - payload.iat > 1000 * 60 * 60 * 24 * 30) return null;

  const rows = await db.select().from(users).where(eq(users.id, payload.uid)).limit(1);
  const user = rows[0];
  if (!user || user.status !== "active") return null;
  return {
    id: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    phone: user.phone,
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new Error("UNAUTHENTICATED");
  return user;
}

export async function requireManager(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "manager") throw new Error("FORBIDDEN");
  return user;
}

/* ---------- أدوات ---------- */

export function randomToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function generatePassword(length = 10): string {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  let out = "";
  const buf = crypto.randomBytes(length);
  for (let i = 0; i < length; i += 1) out += chars[buf[i] % chars.length];
  return out;
}

export async function hasAnyUser(): Promise<boolean> {
  const rows = await db.select({ id: users.id }).from(users).limit(1);
  return rows.length > 0;
}

export async function findUserByLogin(login: string): Promise<typeof users.$inferSelect | null> {
  const value = login.trim();
  if (!value) return null;
  const byEmail = await db.select().from(users).where(eq(users.email, value)).limit(1);
  if (byEmail[0]) return byEmail[0];
  const byPhone = await db.select().from(users).where(eq(users.phone, value)).limit(1);
  return byPhone[0] ?? null;
}
