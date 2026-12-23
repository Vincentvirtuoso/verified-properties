"use client";

import type { IconType } from "react-icons";
import { LuFileText, LuUsers, LuClock3, LuArrowUpRight } from "react-icons/lu";
import { useAuth } from "@/contexts/AuthContext";

const COMING_SOON: Record<
  "lawyer" | "surveyor" | "landlord",
  {
    title: string;
    description: string;
    icon: IconType;
    eyebrow: string;
  }
> = {
  lawyer: {
    title: "Document centre",
    description:
      "Create, organize and share professional property documents and templates with your clients.",
    icon: LuFileText,
    eyebrow: "Document management",
  },
  surveyor: {
    title: "Survey reports",
    description:
      "Prepare, organize and share property survey reports with clients from one place.",
    icon: LuFileText,
    eyebrow: "Survey management",
  },
  landlord: {
    title: "Tenant management",
    description:
      "Review tenant applications and manage important tenant information for your properties.",
    icon: LuUsers,
    eyebrow: "Property management",
  },
};

function ComingSoon({
  icon: Icon,
  title,
  description,
  eyebrow,
}: {
  icon: IconType;
  title: string;
  description: string;
  eyebrow: string;
}) {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-border bg-card">
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-primary/4 blur-3xl" />

      <div className="relative flex flex-col items-center px-6 py-12 text-center sm:py-16">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/10 bg-primary/5 text-primary">
          <Icon className="h-6 w-6" />
        </div>

        <span className="mt-5 text-[11px] font-semibold uppercase tracking-wider text-primary">
          {eyebrow}
        </span>

        <h2 className="mt-2 text-xl font-semibold tracking-tight text-foreground">
          {title}
        </h2>

        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
          {description}
        </p>

        <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-border bg-muted/5 px-3 py-1.5">
          <LuClock3 className="h-3.5 w-3.5 text-muted" />
          <span className="text-xs font-medium text-muted">Coming soon</span>
        </div>

        <p className="mt-5 max-w-sm text-xs leading-relaxed text-muted">
          We're working on bringing this feature to your workspace. Check back
          for updates.
        </p>
      </div>
    </section>
  );
}

export function RoleToolPanel({ subRole }: { subRole?: string | null }) {
  if (!subRole || !(subRole in COMING_SOON)) return null;

  const tool = COMING_SOON[subRole as keyof typeof COMING_SOON];

  return (
    <ComingSoon
      icon={tool.icon}
      title={tool.title}
      description={tool.description}
      eyebrow={tool.eyebrow}
    />
  );
}
