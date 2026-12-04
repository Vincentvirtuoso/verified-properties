import type { Metadata } from "next";
import Link from "next/link";
import {
  FiSearch,
  FiUsers,
  FiShield,
  FiFileText,
  FiArrowRight,
} from "react-icons/fi";
import { Button } from "@affilhomes/shared/ui";
import { clientPropertiesUrl } from "@/lib/urls";
import { CONSULTANT_REQUESTS_LIVE } from "@/lib/features";
import {
  PageContainer,
  SectionHeading,
} from "@/components/marketing/marketing-ui";

const HERO_IMAGE =
  "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=2200&q=85";
const INTRO_IMAGE =
  "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=85";

export const metadata: Metadata = {
  title: { absolute: "Real estate in Nigeria | Verified Properties" },
  description:
    "Learn how Verified Properties supports property discovery, professional connections and more informed property decisions in Nigeria.",
  alternates: { canonical: "/" },
};

const SERVICES = [
  {
    number: "01",
    title: "Property discovery",
    description:
      "Browse property opportunities on our platform and make enquiries about listings.",
    icon: FiSearch,
    href: clientPropertiesUrl(),
    external: true,
  },
  {
    number: "02",
    title: "Professional connections",
    description:
      "Connect with agents and property professionals through a structured enquiry process.",
    icon: FiUsers,
    href: clientPropertiesUrl(),
    external: true,
  },
  {
    number: "03",
    title: "Listing verification",
    description:
      "Agents, companies and listings are checked before they are presented to buyers.",
    icon: FiShield,
    href: "/services",
    external: false,
  },
  ...(CONSULTANT_REQUESTS_LIVE
    ? [
        {
          number: "04",
          title: "Legal guidance",
          description:
            "Request a legal consultant for support with the legal side of a property transaction.",
          icon: FiFileText,
          href: "/legal-consultants",
          external: false,
        },
      ]
    : []),
];

const PRINCIPLES = [
  {
    number: "01",
    title: "Clear information",
    description:
      "Customers should understand what is known, what is pending and what still needs confirmation.",
  },
  {
    number: "02",
    title: "Verification matters",
    description:
      "Checks on professionals and listings are an important part of a more dependable experience.",
  },
  {
    number: "03",
    title: "People matter",
    description:
      "Property transactions involve significant decisions. Technology should be supported by dependable human assistance.",
  },
];

const HERO_POINTS = [
  "Clear information",
  "Professional connections",
  "Dependable support",
];

export default function HomePage() {
  return (
    <main>
      {/* HERO */}
      <section className="relative isolate overflow-hidden bg-neutral-950 text-white">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-20 bg-cover bg-center"
          style={{ backgroundImage: `url('${HERO_IMAGE}')` }}
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-neutral-950 via-neutral-950/85 to-neutral-950/35" />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-neutral-950/40 to-transparent" />

        <PageContainer className="flex min-h-135 items-center py-16 sm:min-h-147.5 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-300">
              Real estate in Nigeria
            </p>

            <h1 className="mt-5 text-balance text-4xl font-semibold leading-[1.12] tracking-tight sm:text-5xl lg:text-6xl">
              Make property decisions with greater clarity.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-7 text-neutral-300">
              Verified Properties helps people explore property opportunities,
              connect with professionals and better understand the process
              involved.
            </p>

            <div className="mt-7">
              <Button href={clientPropertiesUrl()} size="lg" showArrow>
                View properties
              </Button>
            </div>
          </div>
        </PageContainer>
      </section>

      {/* INTRODUCTION */}
      <section className="py-14 sm:py-18">
        <PageContainer>
          <div className="grid items-center gap-9 lg:grid-cols-2 lg:gap-14">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary-700 dark:text-primary-300">
                About Verified Properties
              </p>

              <h2 className="mt-3 max-w-xl text-balance text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl">
                Property is a significant decision. The process should reflect
                that.
              </h2>

              <p className="mt-5 leading-7 text-muted">
                Finding a property is only one part of a transaction. The
                information available, the people involved and the steps that
                follow all matter.
              </p>

              <p className="mt-3 leading-7 text-muted">
                Our focus is to make these interactions clearer and more
                organised for people engaging with real estate in Nigeria.
              </p>

              <Link
                href="/about"
                className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary-700 transition-all hover:gap-3 dark:text-primary-300"
              >
                About the company <FiArrowRight aria-hidden="true" />
              </Link>
            </div>

            <div
              aria-hidden="true"
              className="min-h-75 rounded-xl bg-cover bg-center sm:min-h-92.5"
              style={{ backgroundImage: `url('${INTRO_IMAGE}')` }}
            />
          </div>
        </PageContainer>
      </section>

      {/* SERVICES */}
      <section
        id="services"
        className="border-y border-border bg-neutral-50 py-14 dark:bg-neutral-900/40 sm:py-16"
      >
        <PageContainer>
          <SectionHeading
            eyebrow="Our services"
            title="How we support property decisions"
            description="From discovering listings to connecting with professionals, our services address different parts of the property process."
          />

          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SERVICES.map((service) => {
              const Icon = service.icon;

              return (
                <article
                  key={service.number}
                  className="flex flex-col rounded-lg border border-border bg-background p-5 transition-colors hover:border-primary-500"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted">
                      {service.number}
                    </span>
                    <Icon
                      className="h-5 w-5 text-primary-700 dark:text-primary-300"
                      aria-hidden="true"
                    />
                  </div>

                  <h3 className="mt-6 text-base font-semibold text-foreground">
                    {service.title}
                  </h3>

                  <p className="mt-2 flex-1 text-sm leading-6 text-muted">
                    {service.description}
                  </p>

                  {service.external ? (
                    <a
                      href={service.href}
                      className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary-700 transition-all hover:gap-3 dark:text-primary-300"
                    >
                      Open platform <FiArrowRight aria-hidden="true" />
                    </a>
                  ) : (
                    <Link
                      href={service.href}
                      className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary-700 transition-all hover:gap-3 dark:text-primary-300"
                    >
                      Learn more <FiArrowRight aria-hidden="true" />
                    </Link>
                  )}
                </article>
              );
            })}
          </div>
        </PageContainer>
      </section>

      {/* PRINCIPLES */}
      <section className="py-14 sm:py-18">
        <PageContainer>
          <div className="grid gap-9 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary-700 dark:text-primary-300">
                Our approach
              </p>

              <h2 className="mt-3 text-balance text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl">
                Trust is built through the details.
              </h2>

              <p className="mt-4 max-w-md leading-7 text-muted">
                Property decisions carry financial and personal significance. We
                believe the process should be handled with care and
                accountability.
              </p>
            </div>

            <ol className="divide-y divide-border border-y border-border">
              {PRINCIPLES.map((principle) => (
                <li
                  key={principle.number}
                  className="grid gap-2 py-5 sm:grid-cols-[55px_1fr]"
                >
                  <span className="text-sm font-semibold text-primary-700 dark:text-primary-300">
                    {principle.number}
                  </span>

                  <div>
                    <h3 className="font-semibold text-foreground">
                      {principle.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-6 text-muted">
                      {principle.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </PageContainer>
      </section>
    </main>
  );
}
