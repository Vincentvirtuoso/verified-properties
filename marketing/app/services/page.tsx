import type { Metadata } from "next";
import Link from "next/link";
import { FiArrowRight, FiArrowUpRight } from "react-icons/fi";
import { CONSULTANT_REQUESTS_LIVE } from "@/lib/features";
import { clientPropertiesUrl } from "@/lib/urls";
import {
  PageContainer,
  PageHero,
  SectionHeading,
} from "@/components/marketing/marketing-ui";

export const metadata: Metadata = {
  title: "Services",
  description:
    "Explore the property discovery, enquiry, verification and transaction support services offered by Verified Properties.",
  alternates: { canonical: "/services" },
};

type Service = {
  number: string;
  category: string;
  title: string;
  description: string;
  href: string;
  linkLabel: string;
  external: boolean;
};

const SERVICES: Service[] = [
  {
    number: "01",
    category: "Discovery",
    title: "Property search",
    description:
      "Explore property opportunities by location, property type and price through our dedicated property platform.",
    href: clientPropertiesUrl(),
    linkLabel: "Browse properties",
    external: true,
  },
  {
    number: "02",
    category: "Communication",
    title: "Property enquiries",
    description:
      "Connect with the relevant agent about a property and keep property-related conversations organised through our platform.",
    href: clientPropertiesUrl(),
    linkLabel: "Visit property platform",
    external: true,
  },
  {
    number: "03",
    category: "Trust",
    title: "Verified accounts and listings",
    description:
      "Agents, companies and their listings are checked before publication, helping create a more accountable property environment.",
    href: "/credentials",
    linkLabel: "View our credentials",
    external: false,
  },
  ...(CONSULTANT_REQUESTS_LIVE
    ? [
        {
          number: "04",
          category: "Professional guidance",
          title: "Legal consultants",
          description:
            "Request a legal consultant through a property enquiry. The consultant explains the scope and terms of their work before any engagement begins.",
          href: "/legal-consultants",
          linkLabel: "Learn how it works",
          external: false,
        },
      ]
    : []),
];

const FLOW = [
  {
    title: process.env.NEXT_PUBLIC_APP_NAME,
    body: "Company information, services and credentials.",
  },
  {
    title: "Property platform",
    body: "Property listings, discovery and enquiries.",
  },
];

export default function ServicesPage() {
  return (
    <main>
      <PageHero
        eyebrow="Our services"
        title="The support behind better property decisions."
        description="From discovering properties to connecting with professionals, we make important parts of the property journey easier to navigate."
        breadcrumbs={[{ label: "Services" }]}
      />

      <section className="py-12 sm:py-16">
        <PageContainer>
          <SectionHeading
            eyebrow="What we do"
            title="Our services."
            description="A closer look at the services available through Verified Properties."
          />

          <div className="mt-8 divide-y divide-border border-y border-border">
            {SERVICES.map((service) => (
              <article
                key={service.number}
                className="grid gap-4 py-7 sm:grid-cols-[64px_1fr] sm:gap-7 sm:py-9"
              >
                <span className="text-xs font-semibold tabular-nums text-primary-700 dark:text-primary-300">
                  {service.number}
                </span>

                <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-center lg:gap-8">
                  <div>
                    <p className="text-xs font-medium text-muted">
                      {service.category}
                    </p>

                    <h2 className="mt-2 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                      {service.title}
                    </h2>

                    <p className="mt-2 max-w-2xl text-sm leading-7 text-muted">
                      {service.description}
                    </p>
                  </div>

                  <Link
                    href={service.href}
                    target={service.external ? "_blank" : undefined}
                    rel={service.external ? "noopener noreferrer" : undefined}
                    className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-primary-700 transition-colors hover:text-primary-800 dark:text-primary-300"
                  >
                    {service.linkLabel}
                    {service.external && (
                      <span className="sr-only">(opens in a new tab)</span>
                    )}
                    <FiArrowUpRight aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </PageContainer>
      </section>

      <section className="border-y border-border bg-neutral-50 py-12 dark:bg-neutral-900/40 sm:py-16">
        <PageContainer>
          <div className="grid items-start gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <SectionHeading
              eyebrow="How it fits together"
              title="Two destinations. One experience."
              description="Our website introduces the company and its services. The property platform handles property discovery and enquiries."
            />

            <div className="rounded-2xl border border-border bg-background p-6 sm:p-8">
              <ol className="space-y-0">
                {FLOW.map((step, index) => (
                  <li key={step.title}>
                    <div className="flex items-start gap-4">
                      <span
                        aria-hidden="true"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-xs font-semibold text-primary-700 dark:bg-primary-950 dark:text-primary-300"
                      >
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <h3 className="font-semibold text-foreground">
                          {step.title}
                        </h3>
                        <p className="mt-1 text-sm leading-6 text-muted">
                          {step.body}
                        </p>
                      </div>
                    </div>

                    {index < FLOW.length - 1 && (
                      <div
                        aria-hidden="true"
                        className="my-4 ml-4 h-7 border-l border-dashed border-border"
                      />
                    )}
                  </li>
                ))}
              </ol>

              <Link
                href={clientPropertiesUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary-700 hover:underline dark:text-primary-300"
              >
                Continue to property platform
                <span className="sr-only">(opens in a new tab)</span>
                <FiArrowRight aria-hidden="true" />
              </Link>
            </div>
          </div>
        </PageContainer>
      </section>
    </main>
  );
}
