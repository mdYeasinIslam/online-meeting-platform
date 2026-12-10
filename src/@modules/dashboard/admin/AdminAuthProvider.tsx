"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { adminApi } from "./api";
type Admin = { id: string; email: string; displayName: string; role: "admin" };
const Context = createContext<{ admin: Admin | null; loading: boolean; reload: () => void; logout: () => Promise<void> } | null>(null);
export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(null); const [loading, setLoading] = useState(true); const [revision, setRevision] = useState(0); const router = useRouter();
  useEffect(() => { let live = true; adminApi<{ admin: Admin }>("/auth/me").then(x => { if (live) setAdmin(x.admin); }).catch(() => { if (live) setAdmin(null); }).finally(() => { if (live) setLoading(false); }); return () => { live = false; }; }, [revision]);
  async function logout() { await adminApi<void>("/auth/logout", { method: "POST", body: "{}" }); setAdmin(null); router.replace("/admin/login"); }
  return <Context.Provider value={{ admin, loading, reload: () => setRevision(v => v + 1), logout }}>{children}</Context.Provider>;
}
export function useAdminAuth() { const value = useContext(Context); if (!value) throw new Error("Admin auth provider is missing"); return value; }
