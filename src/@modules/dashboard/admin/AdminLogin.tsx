"use client";
import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { adminApi } from "./api";
import { BaseLoader } from "@/src/@base/components/BaseLoader";
export default function AdminLogin() {
  const [email, setEmail] = useState("admin@gmail.com");
  const [password, setPassword] = useState("YourStrongAdminPass2026");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const params = useSearchParams();
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError("");
    setPending(true);
    try {
      await adminApi("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      router.replace(
        params.get("returnTo")?.startsWith("/admin")
          ? params.get("returnTo")!
          : "/admin",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="grid min-h-screen place-items-center bg-(--color-dashboard-background) p-2 md:p-5 text-white">
      <form
        onSubmit={(e) => void submit(e)}
        className="w-full max-w-md rounded-2xl border border-(--color-dashboard-border) bg-(--color-dashboard-card) p-4 md:p-8"
      >
        <h1 className="text-2xl font-bold">Administrator sign in</h1>
        <p className="mt-2 text-sm text-(--color-dashboard-text-secondary)">
          Use an authorized admin account.
        </p>
        {error && (
          <p role="alert" className="mt-4 text-red-300">
            {error}
          </p>
        )}
        {params.get("error") && (
          <p role="alert" className="mt-4 text-red-300">
            Admin Google sign-in could not be completed.
          </p>
        )}
        <label className="mt-5 block text-sm">
          Email
          <input
            required
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-background)] p-3"
          />
        </label>
        <label className="mt-4 block text-sm">
          Password
          <input
            required
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded border border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-background)] p-3"
          />
        </label>
        <button
          disabled={pending}
          aria-busy={pending}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded bg-(--color-primary-400) hover:bg-(--color-primary-800) p-3 font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending && <BaseLoader color="#fff" size={18} label="Signing in" />}
          {pending ? "Signing in..." : "Sign In"}
        </button>
        {/* <a
          href={`${API_BASE_URL}/admin/auth/google`}
          className="mt-3 block rounded hover:bg-(--color-primary-800) border border-[var(--color-dashboard-border)] p-3 text-center cursor-pointer"
        >
          Continue with Google
        </a> */}
      </form>
    </main>
  );
}
