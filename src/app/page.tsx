import { redirect } from "next/navigation";
import { getSessionUser, hasAnyUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function RootPage() {
  const anyUser = await hasAnyUser();
  if (!anyUser) redirect("/setup");
  const user = await getSessionUser();
  redirect(user ? "/dashboard" : "/login");
}
