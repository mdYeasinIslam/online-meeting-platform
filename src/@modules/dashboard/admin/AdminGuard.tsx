"use client";
import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAdminAuth } from "./AdminAuthProvider";
import { DashboardLoadingOverlay } from "../shared/DashboardLoading";
export default function AdminGuard({ children }: { children: ReactNode }) {
  const { admin, loading } = useAdminAuth();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (!loading && !admin)
      router.replace(`/admin/login?returnTo=${encodeURIComponent(path)}`);
  }, [loading, admin, router, path]);
  if (loading || !admin)
    return <DashboardLoadingOverlay label="Checking admin session" />;
  return children;
}
