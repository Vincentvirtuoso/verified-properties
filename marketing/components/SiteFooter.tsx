import Image from "next/image";
import Link from "next/link";
import { FiArrowUpRight } from "react-icons/fi";
import { clientPropertiesUrl } from "@/lib/urls";
import { CONSULTANT_REQUESTS_LIVE } from "@/lib/features";
import { PageContainer } from "@/components/marketing/marketing-ui";
import { Brandmark } from "./common/BrandMark";

type FooterLink = { label: string; href: string };
type FooterGroup = { title: string; links: FooterLink[] };

const FOOTER_GROUPS: FooterGroup[] = [
  {
    title: "Company",
    links: [
      { label: "About us", href: "/about" },
      { label: "Our services", href: "/services" },
      { label: "Credentials", href: "/credentials" },
      { label: "Contact", href: "/contact" },
    ],
  },
  {
    title: "Information",
    links: [
      { label: "Privacy policy", href: "/privacy" },
      { label: "Terms of service", href: "/terms" },
      ...(CONSULTANT_REQUESTS_LIVE
        ? [{ label: "Legal consultants", href: "/legal-consultants" }]
        : []),
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-background">
      <PageContainer className="py-10 sm:py-12">
        <div className="grid gap-9 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <Brandmark href="/" aria-label="Verified Properties homepage"  />

            <p className="mt-4 max-w-sm text-sm leading-6 text-muted">
              Helping people navigate property opportunities in Nigeria through
              clearer information and dependable support.
            </p>
          </div>

          {FOOTER_GROUPS.map((group) => (
            <nav key={group.title} aria-label={`${group.title} links`}>
              <h2 className="text-sm font-semibold text-foreground">
                {group.title}
              </h2>

              <ul className="mt-4 space-y-2.5">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-sm text-muted transition-colors hover:text-primary"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-9 flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted">
            © {new Date().getFullYear()} Verified Properties. All rights
            reserved.
          </p>

          <a
            href={clientPropertiesUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            Property platform
            <span className="sr-only">(opens in a new tab)</span>
            <FiArrowUpRight aria-hidden="true" />
          </a>
        </div>
      </PageContainer>
    </footer>
  );
}
