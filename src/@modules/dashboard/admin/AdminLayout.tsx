"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AdminAuthProvider, useAdminAuth } from "./AdminAuthProvider";
import AdminGuard from "./AdminGuard";
function Frame({ children }: { children: ReactNode }) { const { admin, logout } = useAdminAuth(); return <div className="min-h-screen bg-slate-950 text-slate-100 md:flex"><aside className="w-full border-b border-slate-800 p-5 md:min-h-screen md:w-60 md:border-b-0 md:border-r"><Link href="/admin" className="text-xl font-bold">Admin Console</Link><nav className="mt-6 grid grid-cols-2 gap-2 md:grid-cols-1">{[["Overview","/admin"],["Users","/admin/users"],["Meetings","/admin/meetings"],["Attendance","/admin/participants"],["Recordings","/admin/recordings"],["Activity","/admin/activity"],["Settings","/admin/settings"]].map(([label,path])=><Link key={path} className="rounded-lg px-3 py-2 hover:bg-slate-800" href={path}>{label}</Link>)}</nav><div className="mt-8 text-sm text-slate-400">{admin?.email}<button onClick={() => void logout()} className="mt-3 block rounded border border-slate-700 px-3 py-2 text-white">Sign out</button></div></aside><main className="min-w-0 flex-1 p-5 md:p-8">{children}</main></div>; }
export default function AdminLayout({ children }: { children: ReactNode }) { const path = usePathname(); if (path === "/admin/login") return <>{children}</>; return <AdminAuthProvider><AdminGuard><Frame>{children}</Frame></AdminGuard></AdminAuthProvider>; }
