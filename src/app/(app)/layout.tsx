import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, Home, LayoutDashboard, LogOut, Users, Wallet, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { acaoSair } from "@/app/acesso/actions";
import { pode, type Papel, type Recurso } from "@/lib/acesso/politicas";
import { exigirUsuario } from "@/lib/acesso/sessao";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

const ROTULO_PAPEL: Record<Papel, string> = { dono: "Dono", gestor: "Gestor", equipe: "Equipe" };

const MENU: { href: string; rotulo: string; recurso: Recurso; icone: typeof Users }[] = [
  { href: "/", rotulo: "Painel", recurso: "painel", icone: LayoutDashboard },
  { href: "/calendario", rotulo: "Calendário", recurso: "calendario", icone: CalendarDays },
  { href: "/imoveis", rotulo: "Imóveis", recurso: "imovel", icone: Home },
  { href: "/financeiro", rotulo: "Financeiro", recurso: "financeiro", icone: Wallet },
  { href: "/usuarios", rotulo: "Usuários", recurso: "usuarios", icone: Users },
];

export default function LayoutApp({ children }: { children: ReactNode }) {
  return (
    <Suspense>
      <Casca>{children}</Casca>
    </Suspense>
  );
}

async function Casca({ children }: { children: ReactNode }) {
  const usuario = await exigirUsuario();
  const papel = usuario.papel as Papel;
  // O menu só mostra o que o papel pode ver; quem digita a URL direto cai na checagem da própria página.
  const itens = MENU.filter((i) => pode(papel, i.recurso, "ler"));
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
          {itens.map(({ href, rotulo, icone: Icone }) => (
            <Link
              key={href}
              href={href}
              className="hover:bg-secondary hover:text-secondary-foreground flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-semibold"
            >
              <Icone className="size-4" aria-hidden /> {rotulo}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-2 text-sm md:flex-col md:items-stretch">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{usuario.nome}</p>
            <p className="text-muted-foreground text-xs">{ROTULO_PAPEL[papel]}</p>
          </div>
          <form action={acaoSair}>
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
