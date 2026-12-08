import { Suspense, type ReactNode } from "react";
import { CalendarDays, CalendarCheck, Contact, Home, LayoutDashboard, MessageSquareText, Settings, Wallet, SquareKanban } from "lucide-react";
import { cookies } from "next/headers";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { can, type Role, type Resource } from "@/lib/access/policies";
import { requireUser } from "@/lib/access/session";
import { AppSidebar, SiteHeader } from "./app-sidebar";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

const ROLE_LABEL: Record<Role, string> = { owner: "Dono", manager: "Gestor", staff: "Equipe" };

const MENU: { href: string; label: string; resource: Resource; icon: typeof Settings }[] = [
  { href: "/", label: "Esta semana", resource: "dashboard", icon: LayoutDashboard },
  { href: "/calendario", label: "Calendário", resource: "calendar", icon: CalendarDays },
  { href: "/reservas", label: "Reservas", resource: "reservation", icon: CalendarCheck },
  { href: "/esteira", label: "Esteira", resource: "pipeline", icon: SquareKanban },
  { href: "/clientes", label: "Clientes", resource: "customer", icon: Contact },
  { href: "/financeiro", label: "Financeiro", resource: "finance", icon: Wallet },
  { href: "/modelos", label: "Modelos de mensagem", resource: "message", icon: MessageSquareText },
  { href: "/imoveis", label: "Imóveis e preços", resource: "property", icon: Home },
  { href: "/configuracoes", label: "Configurações", resource: "settings", icon: Settings },
];

export default function LayoutApp({ children }: { children: ReactNode }) {
  return (
    <Suspense>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const role = user.role as Role;
  // O menu só mostra o que o papel pode ver; quem digita a URL direto cai na checagem da própria página.
  const items = MENU.filter((i) => can(role, i.resource, "read")).map(({ href, label, icon: Icon }) => ({ href, label, icon: <Icon aria-hidden /> }));
  // A sidebar guarda num cookie se foi recolhida.
  const open = (await cookies()).get("sidebar_state")?.value !== "false";
  return (
    <SidebarProvider defaultOpen={open}>
      <AppSidebar items={items} userName={user.name} roleLabel={ROLE_LABEL[role]} />
      <SidebarInset className="min-w-0">
        <SiteHeader items={items} />
        <div className="@container min-w-0 flex-1 p-4 md:p-8">
          <div className="mx-auto w-full max-w-5xl">{children}</div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
