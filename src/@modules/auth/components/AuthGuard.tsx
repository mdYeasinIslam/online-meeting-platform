"use client";
import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "../context/AuthProvider";
import { safeReturnPath } from "../libs/return-path";
import { DashboardLoadingOverlay } from "@/src/@modules/dashboard/shared/DashboardLoading";
export default function AuthGuard({ children }: { children: ReactNode }) {
  const { user, status, error } = useAuth();
  const path = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (status === "ready" && !user)
      router.replace(`/auth?next=${encodeURIComponent(safeReturnPath(path))}`);
  }, [status, user, path, router]);
  if (status === "error")
    console.error(
      typeof error === "string" ? error : "An unknown error occurred.",
    );
  
    // return (
    //   <section className="absolute  p-6">
    //     <p role="alert">{error}</p>
    //     <button
    //       className="mt-4 rounded border p-2"
    //       onClick={() => void refresh()}
    //     >
    //       Retry connection
    //     </button>
    //   </section>
    // );
  if (status === "loading" || !user)
    return path.startsWith("/dashboard") ? <DashboardLoadingOverlay label="Checking your session" /> : children;
    // return (
    //   <p role="status" className="p-6">
    //     Checking your session…
    //   </p>
    // );
  return children;
}
