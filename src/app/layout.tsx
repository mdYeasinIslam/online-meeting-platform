import type { Metadata } from "next";
import type { ReactNode } from "react";
import Provider from "../@libs/context/Provider";
import RouteShell from "../@modules/dashboard/shared/RouteShell";

import "./globals.css";
export const metadata: Metadata = {
  title: "Let's Talk",
  description: "Accessible Bangla meeting thesis",
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#1B2431] text-white">
        <Provider><RouteShell>{children}</RouteShell></Provider>
      </body>
    </html>
  );
}
