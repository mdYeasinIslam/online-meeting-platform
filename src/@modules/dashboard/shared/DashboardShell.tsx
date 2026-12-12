"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  CalendarDays,
  FileVideo,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  UserRound,
  Users,
  Video,
  X,
} from "lucide-react";
import { FaBackward } from "react-icons/fa6";
import { cn } from "@/src/@libs/utils/cn";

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
      href !== "/dashboard/overview" &&
      pathname.startsWith(`${href}/`))
  );
}

function Navigation({ items }: { items: DashboardNavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Dashboard navigation" className="grid grid-cols-1 gap-2">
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
  const [showMenu, setShowMenu] = useState(false);
  const pathname = usePathname();

  // route change hole menu bondho
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShowMenu(false);
  }, [pathname]);

  // menu khola thakle body scroll lock (mobile/tablet)
  useEffect(() => {
    document.body.style.overflow = showMenu ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [showMenu]);

  return (
    <div className="relative min-h-screen bg-(--color-primary-900) text-(--color-dashboard-text-primary) lg:flex">
      {/* Toggle button: lg er niche-e dekhabe */}
      <button
        type="button"
        aria-label={showMenu ? "Close menu" : "Open menu"}
        aria-expanded={showMenu}
        onClick={() => setShowMenu((prev) => !prev)}
        className="fixed top-3 right-4 z-[60] flex size-10 items-center justify-center rounded-lg border border-(--color-dashboard-border) bg-(--color-dashboard-background) text-slate-200 transition-colors hover:bg-(--color-dashboard-input) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 lg:hidden"
      >
        <span className="relative size-5">
          <Menu
            size={20}
            className={cn(
              "absolute inset-0 transition-all duration-300",
              showMenu ? "rotate-90 opacity-0" : "rotate-0 opacity-100",
            )}
          />
          <X
            size={20}
            className={cn(
              "absolute inset-0 transition-all duration-300",
              showMenu ? "rotate-0 opacity-100" : "-rotate-90 opacity-0",
            )}
          />
        </span>
      </button>

      {/* Backdrop: lg er niche-e, menu khola thakle */}
      <div
        aria-hidden="true"
        onClick={() => setShowMenu(false)}
        className={cn(
          "fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity duration-300 lg:hidden",
          showMenu
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0",
        )}
      />

      {/* Sidebar */}
      <aside
        className={cn(
          // base (mobile/tablet): fixed drawer
          "fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col overflow-y-auto border-r border-(--color-dashboard-border) bg-(--color-dashboard-background) p-4 transition-transform duration-300 ease-in-out",
          // lg+: normal static sidebar, shobshomoy visible
          "lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:p-5",
          showMenu ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between gap-3">
          {/* mobile/tablet-e toggle button-er jonno jayga rakha */}
          <div className="">
            <Link
              href={admin ? "/admin" : "/dashboard/overview"}
              className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-slate-50"
            >
              <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
                <Video size={17} aria-hidden="true" />
              </span>
              {title}
            </Link>
            <span className="mt-2 hidden text-xs uppercase tracking-[0.18em] text-(--color-dashboard-text-muted) lg:block">
              {admin ? "Administration" : "Let's Talk"}
            </span>
          </div>
        </div>

        <div className="mt-6 lg:mt-8">
          <Navigation items={navigation} />
        </div>

        {account && (
          <div className="mt-auto border-t border-(--color-dashboard-border) pt-4 text-sm">
            <p
              className="truncate text-(--color-dashboard-text-secondary)"
              title={account}
            >
              {account}
            </p>
            <div className="flex justify-between gap-2">
              {onLogout && (
                <button
                  onClick={onLogout}
                  className="mt-3 inline-flex w-full cursor-pointer items-center gap-2 rounded-lg border border-(--color-dashboard-border) px-3 py-2 text-slate-200 transition-colors hover:bg-(--color-dashboard-input) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <LogOut size={15} aria-hidden="true" />
                  Sign out
                </button>
              )}
              <Link
                href="/"
                className="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-(--color-dashboard-border) px-3 py-2 text-center text-slate-200 transition-colors hover:bg-(--color-dashboard-input) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <FaBackward size={15} aria-hidden="true" />
                Back
              </Link>
            </div>
          </div>
        )}
      </aside>

      {/* pt-16: mobile/tablet-e toggle button-er niche content jeno na dhoke */}
      <main className="min-w-0 flex-1 p-5 pt-16 md:p-8 md:pt-16 lg:pt-8">
        {children}
      </main>
    </div>
  );
}
