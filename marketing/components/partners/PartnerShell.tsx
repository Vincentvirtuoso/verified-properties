"use client";

import { useState, useEffect } from "react";
import type { ComponentType, ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FiArrowUpRight,
  FiFileText,
  FiHelpCircle,
  FiHome,
  FiLogOut,
  FiShield,
  FiTarget,
} from "react-icons/fi";
import { signOut } from "@/app/sign-in/actions";

type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
};

const BASE_NAV: NavItem[] = [
  { href: "/partners", label: "Overview", icon: FiHome },
  { href: "/partners#terms", label: "Partnership terms", icon: FiFileText },
  { href: "/partners#credentials", label: "Credentials", icon: FiShield },
  { href: "/contact", label: "Support", icon: FiHelpCircle },
];

function isActive(pathname: string, hash: string, href: string) {
  const [path, targetHash] = href.split("#");

  if (targetHash) {
    return pathname === path && hash === `#${targetHash}`;
  }

  // Handle the base route for the overview tab
  if (path === "/partners") {
    return pathname === "/partners" && (hash === "" || hash === "#overview");
  }

  return pathname === path;
}

export function PartnerShell({
  email,
  roleLabel,
  showStrategy,
  children,
}: {
  email: string;
  roleLabel: string;
  showStrategy: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [hash, setHash] = useState("");

  useEffect(() => {
    // Set initial hash
    setHash(window.location.hash);

    const handleHashChange = () => {
      setHash(window.location.hash);
    };

    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const items: NavItem[] = showStrategy
    ? [...BASE_NAV, { href: "/strategy", label: "Strategy", icon: FiTarget }]
    : BASE_NAV;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-neutral-50/60 dark:bg-neutral-950">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-5 sm:px-6 sm:py-8 lg:grid-cols-[224px_minmax(0,1fr)] lg:gap-10 lg:px-8">
        <div className="rounded-xl border border-border bg-background p-4 lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                {email.slice(0, 1).toUpperCase()}
              </div>

              <div className="min-w-0">
                <p className="text-xs text-muted">Signed in as</p>
                <p className="truncate text-sm font-semibold text-foreground">
                  {roleLabel}
                </p>
              </div>
            </div>

            <span className="shrink-0 rounded-full bg-neutral-100 px-2.5 py-1 text-[11px] font-medium text-muted dark:bg-neutral-800">
              Partner
            </span>
          </div>

          <p className="mt-3 truncate border-t border-border pt-3 text-xs text-muted">
            {email}
          </p>
        </div>

        <aside className="hidden min-w-0 lg:sticky lg:top-24 lg:block lg:h-fit">
          <div className="rounded-xl border border-border bg-background p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                {email.slice(0, 1).toUpperCase()}
              </div>

              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">
                  {roleLabel}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted">{email}</p>
              </div>
            </div>
          </div>

          <p className="mb-2 mt-6 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
            Workspace
          </p>

          <nav
            aria-label="Partner area navigation"
            className="flex flex-col gap-1"
          >
            {items.map((item) => {
              const Icon = item.icon;
              const active = isActive(pathname, hash, item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`group relative inline-flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors ${
                    active
                      ? "bg-primary/10 text-primary-800 dark:text-primary-200"
                      : "text-muted hover:bg-neutral-100 hover:text-foreground dark:hover:bg-neutral-900"
                  }`}
                >
                  {active && (
                    <span className="absolute inset-y-2 left-0 w-0.75 rounded-full bg-primary" />
                  )}

                  <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
                  <span className="text-sm font-medium">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-5 border-t border-border pt-4">
            <form action={signOut}>
              <button
                type="submit"
                className="inline-flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted transition-colors hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/30 dark:hover:text-red-300"
              >
                <FiLogOut className="h-4 w-4" aria-hidden={true} />
                Sign out
              </button>
            </form>

            <Link
              href="/contact"
              className="mt-2 flex items-center justify-between rounded-lg px-3 py-2 text-xs text-muted hover:text-foreground"
            >
              Need help?
              <FiArrowUpRight className="h-3.5 w-3.5" aria-hidden={true} />
            </Link>
          </div>
        </aside>

        <div className="lg:hidden">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Workspace
            </p>
          </div>

          <nav
            aria-label="Partner area navigation"
            className="grid grid-cols-2 gap-2"
          >
            {items.map((item) => {
              const Icon = item.icon;
              const active = isActive(pathname, hash, item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${
                    active
                      ? "border-primary/30 bg-primary/10 text-primary-800 dark:text-primary-200"
                      : "border-border bg-background text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? "bg-primary/10 text-primary"
                        : "bg-neutral-100 text-muted dark:bg-neutral-800"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden={true} />
                  </span>

                  <span className="min-w-0 truncate text-sm font-semibold">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="min-w-0">{children}</div>

        <div className="flex items-center justify-between border-t border-border pt-4 lg:hidden">
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-foreground"
          >
            <FiHelpCircle className="h-4 w-4" />
            Get support
          </Link>

          <form action={signOut}>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/30 dark:hover:text-red-300"
            >
              <FiLogOut className="h-4 w-4" />
              Sign out
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
