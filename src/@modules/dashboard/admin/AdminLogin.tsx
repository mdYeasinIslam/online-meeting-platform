"use client";
import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { adminApi } from "./api";
import { API_BASE_URL } from "@/src/@libs/api/client";
export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [useReadyMadeCredentials, setUseReadyMadeCredentials] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const params = useSearchParams();
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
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
    }
  }
  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 p-2 md:p-5 text-white">
      <form
        onSubmit={(e) => void submit(e)}
        className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-4 md:p-8"
      >
        <h1 className="text-2xl font-bold">Administrator sign in</h1>
        <p className="mt-2 text-sm text-slate-400">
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
            className="mt-1 w-full rounded border border-slate-700 bg-slate-950 p-3"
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
            className="mt-1 w-full rounded border border-slate-700 bg-slate-950 p-3"
          />
        </label>
        <label className="mt-4 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={useReadyMadeCredentials}
            onChange={(e) => {
              const checked = e.target.checked;
              setUseReadyMadeCredentials(checked);
              setEmail(checked ? "admin@gmail.com" : "");
              setPassword(checked ? "YourStrongAdminPass2026" : "");
            }}
            className="accent-blue-600"
          />
          Use ready-made credentials
        </label>

        <button className="mt-6 w-full rounded bg-blue-600 p-3 font-semibold cursor-pointer">
          Sign in
        </button>
        <a
          href={`${API_BASE_URL}/admin/auth/google`}
          className="mt-3 block rounded border border-slate-700 p-3 text-center cursor-pointer"
        >
          Continue with Google
        </a>
      </form>
    </main>
  );
}
