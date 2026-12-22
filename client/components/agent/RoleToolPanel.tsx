"use client";

import type { IconType } from "react-icons";
import { LuFileText, LuUsers } from "react-icons/lu";
import { BsBuildingFillGear } from "react-icons/bs";
import { useAuth } from "@/contexts/AuthContext";

const COMING_SOON: Record<
  "lawyer" | "surveyor" | "landlord",
  { title: string; description: string; icon: IconType }
> = {
  lawyer: {
    title: "Documents",
    description: "Document templates for your clients.",
    icon: LuFileText,
  },
  surveyor: {
    title: "Surveys",
    description: "Create and share survey reports.",
    icon: LuFileText,
  },
  landlord: {
    title: "Tenants",
    description: "Review and manage tenant applications.",
    icon: LuUsers,
  },
};

function ComingSoon({
  icon: Icon,
  title,
  description,
}: {
  icon: IconType;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border py-14 text-center">
      <Icon className="mx-auto mb-3 h-8 w-8 text-muted" />
      <p className="font-medium text-foreground">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{description}</p>
      <p className="mt-4 text-xs text-muted">Coming soon</p>
    </div>
  );
}

export function RoleToolPanel({ subRole }: { subRole?: string | null }) {
  if (subRole && subRole in COMING_SOON) {
    const tool = COMING_SOON[subRole as keyof typeof COMING_SOON];
    return (
      <ComingSoon
        icon={tool.icon}
        title={tool.title}
        description={tool.description}
      />
    );
  }
  return null;
}
