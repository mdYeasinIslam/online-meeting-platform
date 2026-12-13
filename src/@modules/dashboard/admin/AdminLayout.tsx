"use client";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AdminAuthProvider, useAdminAuth } from "./AdminAuthProvider";
import AdminGuard from "./AdminGuard";
import DashboardShell, { adminNavigation } from "../shared/DashboardShell";
function Frame({ children }: { children: ReactNode }) {
  const { admin, logout } = useAdminAuth();
  return (
    <DashboardShell
      title="Let's Talk"
      account={admin?.email}
      onLogout={() => void logout()}
      navigation={adminNavigation}
      admin
    >
      {children}
    </DashboardShell>
  );
}
export default function AdminLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  if (path === "/admin/login") return <>{children}</>;
  return (
    <AdminAuthProvider>
      <AdminGuard>
        <Frame>{children}</Frame>
      </AdminGuard>
    </AdminAuthProvider>
  );
}
