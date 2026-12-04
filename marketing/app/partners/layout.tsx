import { requireMarketingRole } from "@/lib/access";
import { PartnerShell } from "@/components/partners/PartnerShell";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function PartnersLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const access = await requireMarketingRole("partner", "/partners");

  return (
    <PartnerShell
      email={access.user.email ?? "your account"}
      roleLabel={access.isManagement ? "Management" : "Partner"}
      showStrategy={access.isManagement}
    >
      {children}
    </PartnerShell>
  );
}
