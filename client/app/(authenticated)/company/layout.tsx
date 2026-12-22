import { RequireCompany } from "@/components/access/RouteGates";
import { CompanyDashboardFab } from "@/components/company/CompanyDashboardFab";

export default function CompanyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RequireCompany>
      <div className="space-y-4 p-4 md:p-6">{children}</div>
      <CompanyDashboardFab />
    </RequireCompany>
  );
}
