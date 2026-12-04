import type { Metadata } from "next";
import Link from "next/link";
import { FiArrowRight, FiFileText, FiShield } from "react-icons/fi";
import { Pending } from "@/components/Pending";

export const metadata: Metadata = {
  title: "Partner area",
  robots: { index: false, follow: false },
};

const STATS = [
  { label: "Partnership status", note: "Active or pending" },
  { label: "Remittance this year", note: "Amount remitted to date" },
  { label: "Open items", note: "Items awaiting your action" },
];

const RESOURCES = [
  {
    id: "terms",
    icon: FiFileText,
    title: "Partnership terms",
    body: "The agreed terms, including remittance arrangements.",
  },
  {
    id: "credentials",
    icon: FiShield,
    title: "Credentials",
    body: "Verification and registration details for your partnership.",
  },
];

export default function PartnersPage() {
  return (
    <div className="space-y-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary-700 dark:text-primary-300">
          Overview
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
          Your partner area
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
          Your partnership information in one place. This area is private to
          partners and management.
        </p>
      </header>

      <section aria-labelledby="stats-heading">
        <h2 id="stats-heading" className="sr-only">
          Summary
        </h2>
        <dl className="grid gap-4 sm:grid-cols-3">
          {STATS.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-border bg-background p-5"
            >
              <dt className="text-sm font-medium text-muted">{stat.label}</dt>
              <dd className="mt-3 text-2xl font-semibold text-foreground">
                <Pending>value</Pending>
              </dd>
              <p className="mt-2 text-xs text-muted">{stat.note}</p>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="resources-heading">
        <h2
          id="resources-heading"
          className="text-lg font-semibold text-foreground"
        >
          Resources
        </h2>

        <ul className="mt-4 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-background">
          {RESOURCES.map((resource) => {
            const Icon = resource.icon;
            return (
              <li
                key={resource.id}
                id={resource.id}
                className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                    <Icon className="h-4 w-4" aria-hidden={true} />
                  </span>
                  <div>
                    <p className="font-semibold text-foreground">
                      {resource.title}
                    </p>
                    <p className="mt-1 text-sm text-muted">{resource.body}</p>
                  </div>
                </div>
                <p className="text-sm">
                  <Pending>{resource.title.toLowerCase()}, CEO</Pending>
                </p>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="activity-heading">
        <h2
          id="activity-heading"
          className="text-lg font-semibold text-foreground"
        >
          Recent activity
        </h2>
        <div className="mt-4 rounded-2xl border border-dashed border-border p-8 text-center">
          <p className="text-sm text-muted">No activity to show yet.</p>
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl bg-neutral-950 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div>
          <p className="font-semibold">Questions about your partnership?</p>
          <p className="mt-1 text-sm text-muted">
            Contact the team and we will respond.
          </p>
        </div>
        <Link
          href="/contact"
          className="inline-flex items-center gap-2 text-sm font-semibold text-primary-300 transition-all hover:gap-3"
        >
          Contact us <FiArrowRight aria-hidden={true} />
        </Link>
      </section>
    </div>
  );
}
