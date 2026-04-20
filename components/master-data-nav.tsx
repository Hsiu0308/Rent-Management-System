"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { href: "/master/rooms", label: "房間" },
  { href: "/master/tenants", label: "房客" },
  { href: "/master/contracts", label: "合約" },
];

export function MasterDataNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="主資料分頁" className="subpage-nav">
      {navItems.map((item) => {
        const isActive = pathname === item.href;

        return (
          <Link aria-current={isActive ? "page" : undefined} className={isActive ? "active" : undefined} href={item.href} key={item.href}>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
