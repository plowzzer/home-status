import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, Contact, Home, LayoutDashboard, LogOut, MessageSquareText, Users, Wallet, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/app/access/actions";
import { can, type Role, type Resource } from "@/lib/access/policies";
import { requireUser } from "@/lib/access/session";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

const ROLE_LABEL: Record<Role, string> = { owner: "Dono", manager: "Gestor", staff: "Equipe" };

const MENU: { href: string; label: string; resource: Resource; icon: typeof Users }[] = [
  { href: "/", label: "Painel", resource: "dashboard", icon: LayoutDashboard },
  { href: "/calendario", label: "Calendário", resource: "calendar", icon: CalendarDays },
  { href: "/imoveis", label: "Imóveis", resource: "property", icon: Home },
  { href: "/clientes", label: "Clientes", resource: "customer", icon: Contact },
  { href: "/modelos", label: "Modelos", resource: "message", icon: MessageSquareText },
  { href: "/financeiro", label: "Financeiro", resource: "finance", icon: Wallet },
  { href: "/usuarios", label: "Usuários", resource: "users", icon: Users },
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
      <aside className="bg-card flex shrink-0 flex-col gap-4 border-b p-4 md:w-60 md:border-r md:border-b-0">
        <div className="flex items-center gap-2.5 font-extrabold tracking-tight">
          <span className="bg-primary text-primary-foreground grid size-9 place-items-center rounded-md">
            <Building2 className="size-5" aria-hidden />
          </span>
          Gestão de Imóveis
        </div>
        <nav aria-label="Principal" className="flex gap-1 md:flex-col">
          {items.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="hover:bg-secondary hover:text-secondary-foreground flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-semibold"
            >
              <Icon className="size-4" aria-hidden /> {label}
            </Link>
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
      <main className="min-w-0 flex-1 p-6 md:p-8">{children}</main>
    </div>
  );
}
