"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LuLayoutDashboard } from "react-icons/lu";

export function CompanyDashboardFab() {
  const pathname = usePathname();

  if (pathname === "/company/dashboard") return null;

  return (
    <Link
      href="/company/dashboard"
      aria-label="Back to company dashboard"
      className="fixed right-4 z-40 flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 md:hidden"
      style={{ bottom: "calc(1.5rem + env(safe-area-inset-bottom, 0px))" }}
    >
      <LuLayoutDashboard className="h-4.5 w-4.5" />
    </Link>
  );
}
