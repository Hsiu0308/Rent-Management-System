import { redirect } from "next/navigation";

import { DashboardSidebar } from "@/components/dashboard-sidebar";
import { getOwnerSession } from "@/lib/auth-guard";
import { currentMonthKeyInTaipei, monthLabel } from "@/lib/time";

export default async function ProtectedLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await getOwnerSession();

  if (!session) {
    redirect("/sign-in");
  }

  const billingMonth = currentMonthKeyInTaipei();

  return (
    <main className="dashboard-shell">
      <DashboardSidebar billingMonthLabel={monthLabel(billingMonth)} email={session.user?.email} />
      <section className="dashboard-content stack">{children}</section>
    </main>
  );
}
