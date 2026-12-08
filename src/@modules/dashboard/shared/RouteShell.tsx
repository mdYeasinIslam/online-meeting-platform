"use client";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import LandingHeaderUpdated from "@/src/@base/layouts/LandingHeaderUpdated";
import { AuthProvider } from "@/src/@modules/auth/context/AuthProvider";

export default function RouteShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return <main>{children}</main>;
  return <AuthProvider><LandingHeaderUpdated /><main>{children}</main></AuthProvider>;
}
