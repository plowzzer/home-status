import { Suspense, type ReactNode } from "react";
import { CalendarDays, CalendarCheck, Contact, Home, LayoutDashboard, LogOut, MessageSquareText, Settings, Wallet, Building2, SquareKanban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/app/access/actions";
import { can, type Role, type Resource } from "@/lib/access/policies";
import { requireUser } from "@/lib/access/session";
import { NavLink } from "./nav-link";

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
  const items = MENU.filter((i) => can(role, i.resource, "read"));
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside className="bg-card flex min-w-0 shrink-0 flex-col gap-4 border-b p-4 md:sticky md:top-0 md:h-dvh md:w-62 md:self-start md:overflow-y-auto md:border-r md:border-b-0">
        <div className="flex items-center gap-2.5 font-extrabold tracking-tight">
          <span className="bg-primary text-primary-foreground grid size-9 place-items-center rounded-md">
            <Building2 className="size-5" aria-hidden />
          </span>
          Gestão de Imóveis
        </div>
        <nav aria-label="Principal" className="flex shrink-0 gap-1 overflow-x-auto md:flex-col md:overflow-visible">
          {items.map(({ href, label, icon: Icon }) => (
            <NavLink key={href} href={href}>
              <Icon className="size-[18px]" aria-hidden /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-2 text-sm md:flex-col md:items-stretch">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{user.name}</p>
            <p className="text-muted-foreground text-xs">{ROLE_LABEL[role]}</p>
          </div>
          <form action={signOutAction}>
            <Button type="submit" variant="outline" size="sm" className="w-full">
              <LogOut aria-hidden /> Sair
            </Button>
          </form>
        </div>
      </aside>
      <main className="@container min-w-0 flex-1 p-6 md:p-8">
        <div className="mx-auto w-full max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
