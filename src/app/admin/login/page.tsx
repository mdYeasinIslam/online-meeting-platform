"use client";
import { Suspense } from "react";
import AdminLogin from "@/src/@modules/dashboard/admin/AdminLogin";
export default function Page() {
  return (
    <Suspense>
      <AdminLogin />
    </Suspense>
  );
}
