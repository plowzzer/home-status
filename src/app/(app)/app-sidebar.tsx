"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Building2, LogOut } from "lucide-react";
import { signOutAction } from "@/app/access/actions";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";

export type NavItem = { href: string; label: string; icon: ReactNode };

const isCurrent = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

/** Menu lateral: recolhe no computador e vira uma gaveta no celular. */
export function AppSidebar({ items, userName, roleLabel }: { items: NavItem[]; userName: string; roleLabel: string }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  return (
    <Sidebar variant="inset" collapsible="offcanvas">
      <SidebarHeader>
        <div className="flex items-center gap-2.5 p-1 text-sm font-extrabold tracking-tight">
          <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-md">
            <Building2 className="size-4" aria-hidden />
          </span>
          Gestão de Imóveis
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <nav aria-label="Principal">
              <SidebarMenu className="gap-1">
                {items.map(({ href, label, icon }) => {
                  const current = isCurrent(pathname, href);
                  return (
                    <SidebarMenuItem key={href}>
                      <SidebarMenuButton
                        isActive={current}
                        className="h-11 gap-3 px-3 text-[13px] data-active:font-bold md:h-9"
                        render={<Link href={href} aria-current={current ? "page" : undefined} onClick={() => setOpenMobile(false)} />}
                      >
                        {icon}
                        <span>{label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <div className="flex items-center gap-2.5 p-1">
          <span aria-hidden className="bg-secondary text-secondary-foreground grid size-8 flex-none place-items-center rounded-md text-sm font-bold uppercase">
            {userName.trim().charAt(0)}
          </span>
          <Link href="/conta" title="Minha conta" aria-current={pathname === "/conta" ? "page" : undefined} onClick={() => setOpenMobile(false)} className="min-w-0 flex-1 text-[13px] leading-tight underline-offset-4 hover:underline">
            <p className="truncate font-semibold">{userName}</p>
            <p className="text-muted-foreground text-xs">{roleLabel} · Minha conta</p>
          </Link>
          <form action={signOutAction}>
            <Button type="submit" variant="ghost" size="icon" aria-label="Sair" title="Sair">
              <LogOut aria-hidden />
            </Button>
          </form>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

/** Barra do topo: abre e fecha o menu e diz em que parte do sistema se está. */
export function SiteHeader({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const section = items.find((i) => isCurrent(pathname, i.href))?.label ?? (pathname === "/conta" ? "Minha conta" : "Gestão de Imóveis");
  return (
    <header className="bg-background/90 sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b px-3 backdrop-blur md:static md:rounded-t-xl md:px-4">
      <SidebarTrigger className="size-10 md:size-8" />
      <Separator orientation="vertical" className="my-auto h-4" />
      <p className="truncate px-1 text-sm font-semibold">{section}</p>
    </header>
  );
}
