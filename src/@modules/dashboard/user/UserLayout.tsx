"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/src/@modules/auth/context/AuthProvider";
import DashboardShell, { userNavigation } from "../shared/DashboardShell";

export default function UserLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const router = useRouter();
  return (
    <DashboardShell
      title="User Dashboard"
      account={user?.email}
      navigation={userNavigation}
      onLogout={() => void logout().then(() => router.replace("/auth"))}
    >
      {children}
    </DashboardShell>
  );
}
