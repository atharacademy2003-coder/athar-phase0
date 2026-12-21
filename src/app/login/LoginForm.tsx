"use client";

import { useActionState } from "react";
import { login, type AuthState } from "@/actions/auth";

const initial: AuthState = {};

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initial);

  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-sm font-bold text-ink-2">الإيميل أو رقم الموبايل</span>
        <input name="login" className="field" required autoComplete="username" />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-bold text-ink-2">الباسورد</span>
        <input name="password" type="password" className="field" required autoComplete="current-password" />
      </label>
      {state.error ? (
        <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-bold text-danger">{state.error}</p>
      ) : null}
      <button type="submit" className="btn btn-primary w-full" disabled={pending}>
        {pending ? "..." : "دخول"}
      </button>
    </form>
  );
}
