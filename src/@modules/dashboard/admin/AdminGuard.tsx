"use client";
import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAdminAuth } from "./AdminAuthProvider";
export default function AdminGuard({ children }: { children: ReactNode }) { const { admin, loading } = useAdminAuth(); const router = useRouter(); const path = usePathname(); useEffect(() => { if (!loading && !admin) router.replace(`/admin/login?returnTo=${encodeURIComponent(path)}`); }, [loading, admin, router, path]); if (loading || !admin) return <p className="p-8 text-slate-300">Checking admin session…</p>; return children; }
