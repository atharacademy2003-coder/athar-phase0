"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { ledgerEntries, packagePayments, packages } from "@/db/schema";
import { logAudit } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { todayEgypt, toNum } from "@/lib/format";

async function manager() {
  const user = await getSessionUser();
  if (!user || user.role !== "manager") redirect("/dashboard");
  return user;
}

export async function addPaymentAction(formData: FormData): Promise<void> {
  const user = await manager();
  const packageId = Number(formData.get("packageId"));
  const amount = toNum(formData.get("amount"));
  const method = String(formData.get("method") ?? "cash");
  const paidAt = String(formData.get("paidAt") ?? todayEgypt());
  const note = String(formData.get("note") ?? "").trim();
  const reference = String(formData.get("reference") ?? "").trim();
  const back = String(formData.get("back") ?? "/finance2");

  if (!packageId || amount === 0) redirect(`${back}?err=` + encodeURIComponent("اختار الباقة واكتب المبلغ"));

  const pkg = (await db.select().from(packages).where(eq(packages.id, packageId)).limit(1))[0];
  if (!pkg) redirect(`${back}?err=` + encodeURIComponent("الباقة مش موجودة"));

  const ins = await db
    .insert(packagePayments)
    .values({
      packageId,
      studentId: pkg.studentId,
      amount: String(amount),
      method,
      paidAt,
      note: [note, reference ? `رقم العملية: ${reference}` : ""].filter(Boolean).join(" — ") || null,
      createdByUserId: user.id,
    })
    .returning({ id: packagePayments.id });

  await db.insert(ledgerEntries).values({
    entryType: "payment",
    subjectType: "package",
    subjectId: packageId,
    amount: String(amount),
    direction: "credit",
    reason: note || "دفعة",
    refType: "package_payment",
    refId: ins[0].id,
    createdByUserId: user.id,
    actorName: user.name,
  });

  await logAudit({
    actorUserId: user.id,
    actorName: user.name,
    action: "payment.add",
    entity: "package_payments",
    entityId: ins[0].id,
    after: { packageId, amount, method, paidAt, reference },
    reason: "تسجيل دفعة",
  });

  revalidatePath("/finance");
  revalidatePath("/finance2");
  revalidatePath("/accounts-grid");
  revalidatePath("/due");
  revalidatePath(`/students/${pkg.studentId}`);
  redirect(`${back}?paid=1`);
}

export async function reversePaymentAction(formData: FormData): Promise<void> {
  const user = await manager();
  const paymentId = Number(formData.get("paymentId"));
  const back = String(formData.get("back") ?? "/finance2");
  const reason = String(formData.get("reason") ?? "").trim() || "قيد عكسي";

  const pay = (await db.select().from(packagePayments).where(eq(packagePayments.id, paymentId)).limit(1))[0];
  if (!pay || pay.isReversal) redirect(`${back}?err=` + encodeURIComponent("مش لاقي الدفعة"));

  const ins = await db
    .insert(packagePayments)
    .values({
      packageId: pay.packageId,
      studentId: pay.studentId,
      amount: String(-Math.abs(Number(pay.amount))),
      method: pay.method,
      paidAt: todayEgypt(),
      note: reason,
      reversesPaymentId: pay.id,
      isReversal: true,
      createdByUserId: user.id,
    })
    .returning({ id: packagePayments.id });

  await db.insert(ledgerEntries).values({
    entryType: "reversal",
    subjectType: "package",
    subjectId: pay.packageId,
    amount: String(Math.abs(Number(pay.amount))),
    direction: "debit",
    reason,
    refType: "package_payment",
    refId: ins[0].id,
    createdByUserId: user.id,
    actorName: user.name,
  });

  await logAudit({
    actorUserId: user.id,
    actorName: user.name,
    action: "payment.reverse",
    entity: "package_payments",
    entityId: pay.id,
    before: { amount: pay.amount },
    after: { reversalId: ins[0].id, amount: -Math.abs(Number(pay.amount)) },
    reason,
  });

  revalidatePath("/finance");
  revalidatePath("/finance2");
  revalidatePath(`/students/${pay.studentId}`);
  redirect(`${back}?reversed=1`);
}
