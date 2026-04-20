import { redirect } from "next/navigation";

import { SignInButton } from "@/components/sign-in-button";
import { getOwnerSession } from "@/lib/auth-guard";

export default async function SignInPage() {
  const session = await getOwnerSession();

  if (session) {
    redirect("/");
  }

  return (
    <main className="dashboard-shell">
      <aside className="sidebar card">
        <div className="stack">
          <p className="eyebrow">租務管理</p>
          <h1>Dashboard</h1>
          <p>請使用白名單中的 Google 帳號登入以進入管理介面。</p>
        </div>

        <nav className="sidebar-nav" aria-label="登入說明">
          <a href="#signin-card">Google 登入</a>
          <a href="#signin-card">帳號白名單</a>
        </nav>
      </aside>

      <section id="signin-card" className="dashboard-content">
        <section className="card stack" style={{ maxWidth: 520 }}>
          <h2>Rent Management System</h2>
          <p>單一房東 MVP 版本。僅允許白名單 Google 帳號登入。</p>
          <SignInButton />
        </section>
      </section>
    </main>
  );
}
