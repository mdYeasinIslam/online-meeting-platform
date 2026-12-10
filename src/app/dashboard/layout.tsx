import type { ReactNode } from "react";
import UserLayout from "@/src/@modules/dashboard/user/UserLayout";

export default function Layout({ children }: { children: ReactNode }) {
  return <UserLayout>{children}</UserLayout>;
}
