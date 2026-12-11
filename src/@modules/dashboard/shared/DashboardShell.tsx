"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  Activity,
  BackpackIcon,
  CalendarDays,
  FileVideo,
  LayoutDashboard,
  LogOut,
  Settings,
  UserRound,
  Users,
  Video,
} from "lucide-react";
import { FaBackward } from "react-icons/fa6";

export type DashboardNavItem = {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
};

const icons = {
  overview: LayoutDashboard,
  users: Users,
  meetings: CalendarDays,
  participants: Users,
  recordings: FileVideo,
  activity: Activity,
  settings: Settings,
  home: LayoutDashboard,
  profile: UserRound,
};

export const adminNavigation: DashboardNavItem[] = [
  { label: "Overview", href: "/admin", icon: icons.overview },
  { label: "Users", href: "/admin/users", icon: icons.users },
  { label: "Meetings", href: "/admin/meetings", icon: icons.meetings },
  {
    label: "Attendance",
    href: "/admin/participants",
    icon: icons.participants,
  },
  { label: "Recordings", href: "/admin/recordings", icon: icons.recordings },
  { label: "Activity", href: "/admin/activity", icon: icons.activity },
  { label: "Settings", href: "/admin/settings", icon: icons.settings },
];

export const userNavigation: DashboardNavItem[] = [
  { label: "Home", href: "/dashboard", icon: icons.home },
  { label: "Overview", href: "/dashboard/overview", icon: icons.overview },
  { label: "Meetings", href: "/dashboard/meetings", icon: icons.meetings },
  {
    label: "Attendance",
    href: "/dashboard/participants",
    icon: icons.participants,
  },
  {
    label: "Recordings",
    href: "/dashboard/recordings",
    icon: icons.recordings,
  },
  { label: "Profile", href: "/dashboard/profile", icon: icons.profile },
];

function isActive(pathname: string, href: string) {
  return (
    pathname === href ||
    (href !== "/admin" &&
      href !== "/dashboard" &&
      pathname.startsWith(`${href}/`))
  );
}

function Navigation({ items }: { items: DashboardNavItem[] }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Dashboard navigation"
      className="grid grid-cols-2 gap-2 md:grid-cols-1"
    >
      {items.map(({ label, href, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${active ? "bg-indigo-500/15 text-indigo-200" : "text-[var(--color-dashboard-text-secondary)] hover:bg-[var(--color-dashboard-input)] hover:text-[var(--color-dashboard-text-primary)]"}`}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-indigo-400"
              />
            )}
            <Icon
              aria-hidden="true"
              size={17}
              strokeWidth={active ? 2.4 : 2}
              className={
                active
                  ? "text-indigo-300"
                  : "text-[var(--color-dashboard-text-muted)] group-hover:text-[var(--color-dashboard-text-primary)]"
              }
            />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export default function DashboardShell({
  children,
  title,
  account,
  onLogout,
  navigation,
  admin = false,
}: {
  children: ReactNode;
  title: string;
  account?: string;
  onLogout?: () => void;
  navigation: DashboardNavItem[];
  admin?: boolean;
}) {
  return (
    <div className="min-h-screen bg-(--color-primary-900) text-[var(--color-dashboard-text-primary)] md:flex">
      <aside className="w-full shrink-0 border-b border-[var(--color-dashboard-border)] bg-[var(--color-dashboard-background)] p-4 sm:p-5 md:min-h-screen md:w-64 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between gap-3 md:block">
          <Link
            href={admin ? "/admin" : "/dashboard"}
            className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-slate-50"
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
              <Video size={17} aria-hidden="true" />
            </span>
            {title}
          </Link>
          <span className="hidden text-xs uppercase tracking-[0.18em] text-[var(--color-dashboard-text-muted)] md:mt-2 md:block">
            {admin ? "Administration" : "Workspace"}
          </span>
        </div>
        <div className="mt-5 md:mt-8">
          <Navigation items={navigation} />
        </div>
        {account && (
          <div className="mt-6 border-t border-[var(--color-dashboard-border)] pt-4 text-sm md:mt-8">
            <p className="truncate text-[var(--color-dashboard-text-secondary)]" title={account}>
              {account}
            </p>
            <div className="flex justify-between gap-2">
              {onLogout && (
                <button
                  onClick={onLogout}
                  className="w-full mt-3 inline-flex items-center gap-2 rounded-lg border border-[var(--color-dashboard-border)] px-3 py-2 text-slate-200 transition-colors hover:bg-[var(--color-dashboard-input)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer"
                >
                  <LogOut size={15} aria-hidden="true" />
                  Sign out
                </button>
              )}
              <Link
                href={"/"}
                className="w-full mt-3 inline-flex justify-center items-center gap-2 rounded-lg border border-[var(--color-dashboard-border)] text-center px-3 py-2 text-slate-200 transition-colors hover:bg-[var(--color-dashboard-input)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer"
              >
                <FaBackward size={15} aria-hidden="true" />
                Back
              </Link>
            </div>
          </div>
        )}
      </aside>
      <main className="min-w-0 flex-1 p-5 md:p-8">{children}</main>
    </div>
  );
}
