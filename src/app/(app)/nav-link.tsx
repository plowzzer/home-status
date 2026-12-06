"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Item do menu: o da página atual fica destacado (como no desenho). */
export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const pathname = usePathname();
  const current = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={`flex min-h-11 items-center gap-3 rounded-[14px] px-3.5 text-[15px] ${current ? "bg-[#e6f0fc] font-bold text-[#0f4a96]" : "hover:bg-secondary font-medium"}`}
    >
      {children}
    </Link>
  );
}
