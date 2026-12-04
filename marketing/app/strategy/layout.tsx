import { requireMarketingRole } from "@/lib/access";
import { PartnerShell } from "@/components/partners/PartnerShell";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function StrategyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const access = await requireMarketingRole("management", "/strategy");

  return (
    <PartnerShell
      email={access.user.email ?? "your account"}
      roleLabel="Management"
      showStrategy
    >
      {children}
    </PartnerShell>
  );
}
