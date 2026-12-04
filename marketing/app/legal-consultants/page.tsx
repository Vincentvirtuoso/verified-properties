import type { Metadata } from "next";
import Link from "next/link";
import { FiArrowRight } from "react-icons/fi";
import { Button } from "@affilhomes/shared/ui";
import { Pending } from "@/components/Pending";
import { clientPropertiesUrl } from "@/lib/urls";
import { CONSULTANT_REQUESTS_LIVE } from "@/lib/features";
import {
  PageContainer,
  PageHero,
  SectionHeading,
} from "@/components/marketing/marketing-ui";

export const metadata: Metadata = {
  title: "Legal consultants",
  description:
    "How a legal consultant is requested for a property transaction on Verified Properties, and what happens after the request.",
  alternates: { canonical: "/legal-consultants" },
};

// Wording of each step follows the agreed request flow. Do not reorder without a decision.
const STEPS = [
  {
    title: "Request from an enquiry",
    body: "You request a consultant from an enquiry about a specific property. The request belongs to that property.",
  },
  {
    title: "Consultant accepts or declines",
    body: "The consultant reviews the request. If it accepts, it explains its terms to you before any work begins.",
  },
  {
    title: "Documents requested from the owner",
    body: "The consultant asks the property's owner or lister for the documents it needs. The owner approves each request.",
  },
  {
    title: "The consultant gets back to you",
    body: "The consultant replies with its findings and next steps.",
  },
];

export default function LegalConsultantsPage() {
  return (
    <main>
      <PageHero
        eyebrow="Legal consultants"
        title="Professional support for the legal side of a transaction."
        description="Legal consultants help with the legal aspects of a property transaction. Here is how a request works."
        breadcrumbs={[
          { label: "Services", href: "/services" },
          { label: "Legal consultants" },
        ]}
      />

      {/* INTRO */}
      <section className="py-12 sm:py-16">
        <PageContainer>
          <div className="grid gap-9 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <SectionHeading
              eyebrow="About the service"
              title="Requested from your enquiry."
            />
            <div className="space-y-4 text-sm leading-7 text-muted sm:text-base">
              <p>
                <Pending>short introduction, CEO and counsel</Pending>
              </p>
            </div>
          </div>
        </PageContainer>
      </section>

      {/* STEPS */}
      <section className="border-y border-border bg-neutral-50 py-12 dark:bg-neutral-900/40 sm:py-16">
        <PageContainer>
          <SectionHeading
            eyebrow="How it works"
            title="From request to response."
            description="Each step happens in order. Nothing starts until the consultant has accepted and explained its terms."
          />

          <ol className="mt-9 grid gap-0 sm:grid-cols-2 sm:gap-x-10">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="border-t border-border py-6 first:border-t-0 sm:nth-2:border-t-0 sm:py-7"
              >
                <div className="flex items-start gap-5">
                  <span className="pt-1 text-xs font-semibold tabular-nums text-primary-700 dark:text-primary-300">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-foreground">
                      {step.title}
                    </h3>
                    <p className="mt-2 max-w-lg text-sm leading-7 text-muted">
                      {step.body}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </PageContainer>
      </section>

      {/* FEES */}
      <section className="py-12 sm:py-16">
        <PageContainer>
          <div className="rounded-2xl border border-border bg-background p-7 sm:p-9">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-700 dark:text-primary-300">
              Fees
            </p>
            <h2 className="mt-3 text-xl font-semibold text-foreground">
              Terms are agreed before any work starts.
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">
              <Pending>fee disclosure, CEO and counsel</Pending>
            </p>
          </div>
        </PageContainer>
      </section>

      {/* CTA */}
      <section className="pb-16 sm:pb-20">
        <PageContainer>
          {CONSULTANT_REQUESTS_LIVE ? (
            <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-xl text-sm leading-7 text-muted">
                Requests start from a property enquiry. Find a property to
                begin.
              </p>
              <Button href={clientPropertiesUrl()} size="lg" showArrow>
                Find a property
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-start gap-4 rounded-2xl bg-neutral-950 p-7 text-white sm:flex-row sm:items-center sm:justify-between sm:p-9">
              <p className="max-w-xl text-sm leading-7 text-neutral-300">
                Legal consultant requests are being prepared and will be
                available soon.
              </p>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 text-sm font-semibold text-primary-300 hover:gap-3"
              >
                Contact us <FiArrowRight aria-hidden="true" />
              </Link>
            </div>
          )}
        </PageContainer>
      </section>
    </main>
  );
}
