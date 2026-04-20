"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavItem = {
  href: string;
  label: string;
  activePrefix?: string;
};

const navItems = [
  { href: "/billing", label: "出帳控制" },
  { href: "/meter", label: "抄表待辦" },
  { href: "/payments", label: "帳單收款" },
  { href: "/history", label: "歷史紀錄" },
  { href: "/master/rooms", label: "主資料管理", activePrefix: "/master" },
] satisfies NavItem[];

export function DashboardSidebarNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="主要區塊" className="sidebar-nav">
      {navItems.map((item) => {
        const isActive = item.activePrefix ? pathname.startsWith(item.activePrefix) : pathname === item.href;

        return (
          <Link aria-current={isActive ? "page" : undefined} className={isActive ? "active" : undefined} href={item.href} key={item.href}>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
