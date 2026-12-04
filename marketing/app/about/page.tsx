import type { Metadata } from "next";
import Link from "next/link";
import { FiArrowUpRight } from "react-icons/fi";
import { Pending } from "@/components/Pending";
import {
  PageContainer,
  PageHero,
  SectionHeading,
} from "@/components/marketing/marketing-ui";
import { TeamSection } from "@/components/marketing/TeamSection";

// Stock photo, for layout only. Replace with our own photography before launch.
const COMPANY_IMAGE =
  "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=85";

export const metadata: Metadata = {
  title: "About",
  description:
    "Learn about Verified Properties, our approach to real estate and the principles behind our platform in Nigeria.",
  alternates: { canonical: "/about" },
};

const PRINCIPLES = [
  {
    number: "01",
    title: "Clear property information",
    body: "We distinguish between confirmed details and information that is still pending, giving customers a clearer picture of the properties they explore.",
  },
  {
    number: "02",
    title: "Informed decisions",
    body: "Property transactions involve important commitments. We help customers understand the process and the checks worth considering.",
  },
  {
    number: "03",
    title: "Respect for privacy",
    body: "Customer enquiries and records are handled with appropriate care, access controls and consent.",
  },
  {
    number: "04",
    title: "People remain important",
    body: "Technology makes the process more organised, but meaningful support and accountability still depend on people.",
  },
];

export default function AboutPage() {
  return (
    <main>
      <PageHero
        eyebrow="About Verified Properties"
        title="A clearer way to navigate real estate."
        description="We help people discover property opportunities and approach property transactions with better information and support."
        breadcrumbs={[{ label: "About" }]}
      />

      <section className="py-12 sm:py-16">
        <PageContainer>
          <div className="grid items-center gap-9 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <div>
              <SectionHeading
                eyebrow="Our company"
                title="Property decisions deserve more clarity."
              />

              <div className="mt-5 space-y-4 text-sm leading-7 text-muted sm:text-base">
                <p>
                  Verified Properties is a real estate business focused on
                  helping people find property opportunities and navigate
                  transactions with greater confidence.
                </p>
                <p>
                  We bring property listings, enquiries, verification and
                  transaction support into a connected experience for Nigeria.
                </p>
                <p>
                  Our work is guided by a simple idea: people should have access
                  to clear information and understand the steps involved before
                  making important property decisions.
                </p>
              </div>
            </div>

            <div
              aria-hidden="true"
              className="aspect-5/4 rounded-2xl bg-cover bg-center lg:ml-5"
              style={{ backgroundImage: `url('${COMPANY_IMAGE}')` }}
            />
          </div>
        </PageContainer>
      </section>

      <section className="border-y border-border bg-neutral-50 py-12 dark:bg-neutral-900/40 sm:py-16">
        <PageContainer>
          <SectionHeading
            eyebrow="Our principles"
            title="What guides our work."
            description="The standards we aim to bring to our platform, services and customer relationships."
          />

          <ol className="mt-9 grid gap-0 sm:grid-cols-2 sm:gap-x-10">
            {PRINCIPLES.map((principle) => (
              <li
                key={principle.number}
                className="border-t border-border py-6 first:border-t-0 sm:py-7 sm:nth-2:border-t-0"
              >
                <div className="flex items-start gap-5">
                  <span className="pt-1 text-xs font-semibold tabular-nums text-primary-700 dark:text-primary-300">
                    {principle.number}
                  </span>

                  <div>
                    <h3 className="text-base font-semibold text-foreground">
                      {principle.title}
                    </h3>
                    <p className="mt-2 max-w-lg text-sm leading-7 text-muted">
                      {principle.body}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </PageContainer>
      </section>

      <section className="py-12 sm:py-16">
        <PageContainer>
          <TeamSection />
        </PageContainer>
      </section>

      <section className="py-12 sm:py-16">
        <PageContainer>
          <SectionHeading
            eyebrow="Looking ahead"
            title="Our vision and mission."
            description="The direction behind the work we do."
          />

          <div className="mt-8 grid gap-4 lg:grid-cols-2">
            <article className="rounded-2xl bg-neutral-950 p-7 text-white sm:p-9">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary-300">
                Our vision
              </p>
              <h3 className="mt-4 text-2xl font-semibold">
                Where we are going
              </h3>
              <p className="mt-4 text-sm leading-7 text-neutral-300">
                <Pending>vision statement, CEO</Pending>
              </p>
            </article>

            <article className="rounded-2xl border border-border bg-background p-7 sm:p-9">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary-700 dark:text-primary-300">
                Our mission
              </p>
              <h3 className="mt-4 text-2xl font-semibold text-foreground">
                What drives us
              </h3>
              <p className="mt-4 text-sm leading-7 text-muted">
                <Pending>mission statement, CEO</Pending>
              </p>
            </article>
          </div>
        </PageContainer>
      </section>

      <div className="border-t border-border py-6">
        <PageContainer>
          <Link
            href="/services"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary-700 transition-colors hover:text-primary-800 dark:text-primary-300"
          >
            Explore our services
            <FiArrowUpRight aria-hidden="true" />
          </Link>
        </PageContainer>
      </div>
    </main>
  );
}
