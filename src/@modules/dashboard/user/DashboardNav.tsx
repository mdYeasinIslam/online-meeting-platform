import Link from "next/link";
export default function DashboardNav() {
  return (
    <nav
      aria-label="Dashboard sections"
      className="my-5 flex flex-wrap gap-3 text-sm"
    >
      {[
        // ["Home", "/dashboard"],
        ["Overview", "/dashboard/overview"],
        ["Meetings", "/dashboard/meetings"],
        ["Attendance", "/dashboard/participants"],
        ["Recordings", "/dashboard/recordings"],
        ["Profile", "/dashboard/profile"],
      ].map(([name, href]) => (
        <Link
          key={href}
          href={href}
          className="rounded-lg border border-(--color-dashboard-border) px-3 py-2 hover:bg-(--color-dashboard-input)"
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
