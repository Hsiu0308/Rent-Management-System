import { DashboardSidebarNav } from "@/components/dashboard-sidebar-nav";
import { SignOutButton } from "@/components/sign-out-button";

type Props = {
  billingMonthLabel: string;
  email: string | null | undefined;
};

export function DashboardSidebar({ billingMonthLabel, email }: Props) {
  return (
    <aside className="sidebar card">
      <div className="stack">
        <p className="eyebrow">租務管理</p>
        <h1>Dashboard</h1>
        <p>
          帳期：{billingMonthLabel}
          <br />
          登入：{email ?? "-"}
        </p>
      </div>

      <DashboardSidebarNav />

      <div className="divider" />
      <SignOutButton />
    </aside>
  );
}
