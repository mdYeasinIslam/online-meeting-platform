"use client";
import type { ReactNode } from "react";
import AdminLayout from "@/src/@modules/dashboard/admin/AdminLayout";
export default function Layout({ children }: { children: ReactNode }) {
  return <AdminLayout>{children}</AdminLayout>;
}
