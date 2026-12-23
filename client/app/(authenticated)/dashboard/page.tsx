"use client";

import type { IconType } from "react-icons";
import { Fragment, ReactNode, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { fetchMyListings } from "@affilhomes/shared/supabase";
import { Avatar, Skeleton } from "@affilhomes/shared/ui";
import { Button } from "@affilhomes/shared/ui/Button";
import {
  Role,
  PopulatedUser,
  PopulatedProperty,
  PropertyStatus,
} from "@affilhomes/shared/types";
import {
  LuHeart,
  LuHistory,
  LuCirclePlus,
  LuUsers,
  LuBriefcase,
  LuArrowUpRight,
  LuRocket,
  LuMessageSquare,
  LuFileText,
  LuPhone,
  LuSparkles,
  LuMapPin,
  LuImage,
  LuUserCog,
} from "react-icons/lu";
import { FiZap } from "react-icons/fi";
import {
  BsBarChartSteps,
  BsBuildingAdd,
  BsBuildingFillGear,
} from "react-icons/bs";
import { useAuth } from "@/contexts/AuthContext";
import { useSavedProperties } from "@/contexts/SavedPropertiesContext";
import { properties } from "@/data/properties";
import { cn } from "@/lib/utils";
import {
  MyListingsPanel,
  // EnquiriesPanel,
  AgentAnalyticsPanel,
  AiPlansPanel,
  RoleToolPanel,
} from "@/components/agent/panels";
import { PropertyCard } from "@/components/property/PropertyCard";
import UserHeaderCard from "@/components/common/UserHeaderCard";
import { OverflowMenu } from "@/components/common/OverflowMenu";
import { ProfileModal } from "@/components/profile/ProfileModal";
import { useCompactOnScroll } from "@/hooks/useCompactOnScroll";
import { useStickyBannerOffset } from "@/hooks/useStickyBannerOffset";

/* -------------------------------------------------------------------------- */
/*                                   Types                                    */
/* -------------------------------------------------------------------------- */

type QuickActionColor =
  | "primary"
  | "amber"
  | "blue"
  | "emerald"
  | "purple"
  | "gray";

type QuickAction = {
  label: string;
  icon: IconType;
  href: string;
  color: QuickActionColor;
};

type AgentTabId = "overview" | "listings" | "analytics" | "role" | "plans";

type AgentTab = { id: AgentTabId; label: string };

type RoleKey = // |"realtor"
  "lawyer" | "surveyor" | "landlord";

/* -------------------------------------------------------------------------- */
/*                                 Constants                                  */
/* -------------------------------------------------------------------------- */

const LISTING_STATUS: Record<
  PropertyStatus,
  { label: string; className: string }
> = {
  active: { label: "Live", className: "bg-emerald-500/10 text-emerald-600" },
  draft: {
    label: "Pending review",
    className: "bg-amber-500/10 text-amber-600",
  },
  sold: { label: "Sold", className: "bg-blue-500/10 text-blue-600" },
  rented: { label: "Rented", className: "bg-blue-500/10 text-blue-600" },
  inactive: {
    label: "Inactive",
    className: "bg-muted/30 text-muted-foreground",
  },
};

const ROLE_TAB_LABEL: Record<RoleKey, string> = {
  // realtor: "Brokerage",
  lawyer: "Documents",
  surveyor: "Surveys",
  landlord: "Tenants",
};

const ROLE_ICON: Record<RoleKey, IconType> = {
  // realtor: BsBuildingFillGear,
  lawyer: LuFileText,
  surveyor: LuFileText,
  landlord: LuUsers,
};

const HOVER_CLASS: Record<QuickActionColor, string> = {
  primary: "hover:border-primary/50 hover:bg-primary/5",
  amber: "hover:border-amber-500/50 hover:bg-amber-500/5",
  blue: "hover:border-blue-500/50 hover:bg-blue-500/5",
  emerald: "hover:border-emerald-500/50 hover:bg-emerald-500/5",
  purple: "hover:border-purple-500/50 hover:bg-purple-500/5",
  gray: "hover:border-muted-foreground/30",
};

const PAGE_WRAPPER = "mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8";

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

const isRoleKey = (value?: string | null): value is RoleKey =>
  !!value && value in ROLE_TAB_LABEL;

const tabHref = (id: AgentTabId) =>
  id === "overview" ? "/dashboard" : `/dashboard?tab=${id}`;

/** Agent tabs depend on sub-role: the role tab only appears for role-specific agents. */
function getAgentTabs(subRole?: string | null): AgentTab[] {
  const base: AgentTab[] = [
    { id: "overview", label: "Overview" },
    { id: "listings", label: "Listings" },
    { id: "analytics", label: "Analytics" },
  ];
  const role: AgentTab[] = isRoleKey(subRole)
    ? [{ id: "role", label: ROLE_TAB_LABEL[subRole] }]
    : [];
  return [...base, ...role, { id: "plans", label: "AI plans" }];
}

function DashboardCard({
  icon,
  label,
  value,
  href,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  href?: string;
}) {
  const content = (
    <div className="flex h-full items-center gap-4 rounded-2xl border border-border bg-card p-6 transition-all hover:shadow-md">
      <div className="shrink-0 rounded-xl bg-primary/10 p-3 text-2xl text-primary">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-muted">{label}</p>
        <p className="truncate text-2xl font-bold">{value}</p>
      </div>
    </div>
  );

  return href ? (
    <Link href={href} className="block h-full">
      {content}
    </Link>
  ) : (
    content
  );
}

function ListingStatusRow({ item }: { item: PopulatedProperty }) {
  const status = LISTING_STATUS[item.status];
  const image = item.image ?? item.gallery?.[0]?.url;
  const place = [item.location.city, item.location.state]
    .filter(Boolean)
    .join(", ");

  return (
    <Link
      href={`/properties/${item.slug}`}
      className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 transition-all hover:shadow-md"
    >
      {image ? (
        <img
          src={image}
          alt=""
          className="h-16 w-20 shrink-0 rounded-xl bg-muted object-cover"
        />
      ) : (
        <div className="flex h-16 w-20 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <LuImage />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{item.title}</p>
        <p className="flex items-center gap-1 truncate text-sm text-muted">
          <LuMapPin className="shrink-0" />
          {place}
        </p>
      </div>
      <span
        className={cn(
          "shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
          status.className,
        )}
      >
        {status.label}
      </span>
    </Link>
  );
}

function RecentListings({
  title,
  listings,
  loading = false,
  viewAllHref,
  renderItem,
}: {
  title: string;
  listings: PopulatedProperty[];
  loading?: boolean;
  viewAllHref?: string;
  renderItem?: (item: PopulatedProperty) => ReactNode;
}) {
  const visibleListings = listings.slice(0, 3);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-foreground">{title}</h3>

        {!loading && listings.length > 0 && (
          <span className="text-xs text-muted-foreground">
            {listings.length} {listings.length === 1 ? "listing" : "listings"}
          </span>
        )}
      </div>

      {loading ? (
        renderItem ? (
          <div
            className="space-y-3"
            aria-label="Loading listings"
            aria-busy="true"
          >
            {[1, 2, 3].map((item) => (
              <RecentListingRowSkeleton key={item} />
            ))}
          </div>
        ) : (
          <div
            className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
            aria-label="Loading listings"
            aria-busy="true"
          >
            {[1, 2, 3].map((item) => (
              <PropertyCardSkeleton key={item} />
            ))}
          </div>
        )
      ) : listings.length === 0 && !loading ? (
        <div className="rounded-2xl border border-dashed border-border bg-muted/30 px-6 py-10 text-center">
          <p className="text-sm font-medium text-foreground">No listings yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Your recent listings will appear here.
          </p>
        </div>
      ) : (
        <>
          {renderItem ? (
            <div className="space-y-3">
              {visibleListings.map((item) => (
                <Fragment key={item._id}>{renderItem(item)}</Fragment>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {visibleListings.map((item) => (
                <PropertyCard key={item._id} {...item} />
              ))}
            </div>
          )}

          {viewAllHref && (
            <div className="flex justify-center pt-2">
              <Button href={viewAllHref} variant="outline" size="sm">
                View all listings
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function RecentListingRowSkeleton() {
  return (
    <div className="flex gap-3 rounded-2xl border border-border bg-card p-3">
      <Skeleton className="h-20 w-24 shrink-0 rounded-xl" />

      <div className="min-w-0 flex-1 space-y-2 py-1">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-3 w-2/3" />
      </div>
    </div>
  );
}

function PropertyCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <Skeleton className="aspect-4/3 w-full rounded-none" />

      <div className="space-y-3 p-4">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-4 w-2/5" />

        <div className="flex gap-3 pt-1">
          <Skeleton className="h-3 w-1/4" />
          <Skeleton className="h-3 w-1/4" />
          <Skeleton className="h-3 w-1/4" />
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Viewer                                   */
/* -------------------------------------------------------------------------- */

function ViewerDashboard({ user }: { user: PopulatedUser }) {
  const { savedCount } = useSavedProperties();
  const recommended = properties.slice(0, 2);
  const budget = user.viewerProfile?.budgetRange;

  return (
    <div className="space-y-8">
      <h2 className="text-2xl font-bold">
        Welcome back, {user.name.split(" ")[0]}!
      </h2>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <DashboardCard
          icon={<LuHeart />}
          label="Saved homes"
          value={savedCount}
          href="/saved-properties"
        />
        <DashboardCard
          icon={<LuHistory />}
          label="Preferred locations"
          value={user.viewerProfile?.preferredLocations?.length ?? 0}
        />
        <DashboardCard
          icon={<LuCirclePlus />}
          label="Budget range"
          value={
            budget
              ? `${budget.currency} ${budget.max?.toLocaleString()}`
              : "Flexible"
          }
        />
      </div>

      <RecentListings title="Recommended for you" listings={recommended} />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Agent                                    */
/* -------------------------------------------------------------------------- */

function AgentOverview({ user }: { user: PopulatedUser }) {
  const agentProfile = user.agentProfile;
  const subRole = agentProfile?.subRole;
  const [agentListings, setAgentListings] = useState<PopulatedProperty[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setAgentListings([]);

    fetchMyListings(user)
      .then((rows) => {
        if (!cancelled) {
          setAgentListings(rows.filter((p) => p.ownerType === "agent"));
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("Failed to load listings:", error);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const quickActions: QuickAction[] = [
    {
      label: "List a property",
      icon: BsBuildingAdd,
      href: "/list-property",
      color: "primary",
    },
    {
      label: "Boost a listing",
      icon: LuRocket,
      href: tabHref("listings"),
      color: "amber",
    },
    {
      label: "View enquiries",
      icon: LuMessageSquare,
      href: "/enquiries",
      color: "blue",
    },
    {
      label: "Analytics",
      icon: BsBarChartSteps,
      href: tabHref("analytics"),
      color: "emerald",
    },
    {
      label: "AI calling plans",
      icon: LuSparkles,
      href: tabHref("plans"),
      color: "emerald",
    },
    ...(isRoleKey(subRole)
      ? [
          {
            label: ROLE_TAB_LABEL[subRole],
            icon: ROLE_ICON[subRole],
            href: tabHref("role"),
            color: "purple" as const,
          },
        ]
      : []),
    {
      label: "Contact support",
      icon: LuPhone,
      href: "/support",
      color: "gray",
    },
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <DashboardCard
          icon={<LuCirclePlus />}
          label="Active listings"
          value={agentProfile?.activeListings ?? agentListings.length}
          href={tabHref("listings")}
        />
        <DashboardCard
          icon={<FiZap />}
          label="Boosted listings"
          value={agentProfile?.activeBoostedListings ?? 0}
          href={tabHref("listings")}
        />
        {subRole === "realtor" && (
          <DashboardCard
            icon={<LuUsers />}
            label="Brokerage"
            value={agentProfile?.brokerage ?? "Independent"}
          />
        )}
        {subRole === "landlord" && (
          <DashboardCard
            icon={<LuArrowUpRight />}
            label="Properties owned"
            value={agentProfile?.activeListings ?? 0}
          />
        )}
        {(subRole === "lawyer" || subRole === "surveyor") && (
          <DashboardCard
            icon={<LuBriefcase />}
            label="Professional ID"
            value={agentProfile?.licenseNumber ?? "N/A"}
          />
        )}
      </div>

      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
          <LuRocket className="text-primary" />
          Quick actions
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Button
                key={action.label}
                variant="outline"
                size="sm"
                fullWidth
                href={action.href}
                className={cn("justify-start gap-2", HOVER_CLASS[action.color])}
                leftIcon={<Icon className="h-4 w-4" />}
              >
                {action.label}
              </Button>
            );
          })}
        </div>
      </section>

      <RecentListings
        title="Your recent listings"
        listings={agentListings}
        viewAllHref={tabHref("listings")}
        renderItem={(item) => <ListingStatusRow item={item} />}
        loading={loading}
      />
    </div>
  );
}

function AgentCompactHeader({
  user,
  onProfileOpen,
}: {
  user: PopulatedUser;
  onProfileOpen: () => void;
}) {
  return (
    <div className="flex h-14 items-center gap-3 rounded-xl border border-border bg-card px-3">
      <Avatar
        src={user.avatar || "/avatar-placeholder.png"}
        alt={user.name}
        name={user.name}
      />
      <p className="min-w-0 flex-1 truncate font-semibold text-foreground">
        {user.name}
      </p>
      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
        Agent
      </span>
      <OverflowMenu
        items={[
          {
            label: "View profile",
            onClick: onProfileOpen,
            icon: <LuUserCog />,
          },
        ]}
      />
    </div>
  );
}

function AgentWorkspace({
  user,
  onProfileOpen,
}: {
  user: PopulatedUser;
  onProfileOpen: () => void;
}) {
  const params = useSearchParams();
  const compact = useCompactOnScroll();
  useStickyBannerOffset();

  const tabs = getAgentTabs(user.agentProfile?.subRole);
  const requested = params.get("tab");
  const active: AgentTabId = tabs.some((t) => t.id === requested)
    ? (requested as AgentTabId)
    : "overview";

  const unreadEnquiries = 0; // TODO: wire to the enquiry inbox count

  return (
    <div>
      {/* Full header collapses in place so the content below moves smoothly */}
      <motion.div
        initial={false}
        animate={{
          height: compact ? 0 : "auto",
          opacity: compact ? 0 : 1,
          marginBottom: compact ? 0 : 24,
        }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="overflow-hidden"
        inert={compact}
      >
        <UserHeaderCard user={user} onProfileOpen={onProfileOpen} />
      </motion.div>

      {/* One sticky group: compact bar above the tabs */}
      <div
        className="sticky z-30 bg-background/95 backdrop-blur"
        style={{ top: "var(--banner-navbar-height, 0px)" }}
      >
        <motion.div
          initial={false}
          animate={{
            height: compact ? 56 : 0,
            opacity: compact ? 1 : 0,
            marginBottom: compact ? 8 : 0,
          }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="overflow-hidden"
          inert={!compact}
        >
          <AgentCompactHeader user={user} onProfileOpen={onProfileOpen} />
        </motion.div>

        <nav
          role="tablist"
          aria-label="Agent workspace"
          className="flex gap-1 overflow-x-auto border-b border-border scrollbar-none"
        >
          {tabs.map((tab) => (
            <Link
              key={tab.id}
              href={tabHref(tab.id)}
              scroll={false}
              role="tab"
              aria-selected={active === tab.id}
              className={cn(
                "flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
                active === tab.id
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted hover:text-foreground",
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      </div>

      <div role="tabpanel" className="mt-6">
        {active === "overview" && <AgentOverview user={user} />}
        {active === "listings" && <MyListingsPanel />}
        {/* {active === "enquiries" && <EnquiriesPanel />} */}
        {active === "analytics" && <AgentAnalyticsPanel />}
        {active === "plans" && <AiPlansPanel />}
        {active === "role" && (
          <RoleToolPanel subRole={user.agentProfile?.subRole} />
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Page                                     */
/* -------------------------------------------------------------------------- */

function DashboardSkeleton() {
  return (
    <div className="space-y-8 animate-pulse">
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 sm:flex-row sm:items-center">
        <div className="h-16 w-16 shrink-0 rounded-full bg-muted/30" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="h-5 w-40 rounded bg-muted/30" />
          <div className="h-4 w-56 rounded bg-muted/30" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="h-24 rounded-2xl border border-border bg-card"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="h-40 rounded-2xl border border-border bg-card"
          />
        ))}
      </div>
    </div>
  );
}

function DashboardPageInner() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.push("/login");
  }, [isLoading, isAuthenticated, router]);

  // Redirects belong in an effect, not during render.
  useEffect(() => {
    if (!isLoading && user?.activeRole === Role.Company) {
      router.replace("/company/dashboard");
    }
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return (
      <div className={PAGE_WRAPPER}>
        <DashboardSkeleton />
      </div>
    );
  }

  if (user.activeRole === Role.Company) return null;

  return (
    <div className={PAGE_WRAPPER}>
      {user.activeRole === Role.Agent ? (
        <AgentWorkspace
          user={user}
          onProfileOpen={() => setProfileOpen(true)}
        />
      ) : (
        <ViewerDashboard user={user} />
      )}
      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={null}>
      <DashboardPageInner />
    </Suspense>
  );
}
