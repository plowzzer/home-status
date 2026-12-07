import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

const TABS = [
  { href: "/configuracoes/canais", label: "Canais" },
  { href: "/configuracoes/usuarios", label: "Usuários" },
] as const;

export function SettingsTabs({ current }: { current: (typeof TABS)[number]["href"] }) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-extrabold tracking-tight">Configurações</h1>
      <nav aria-label="Configurações" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} aria-current={t.href === current ? "page" : undefined} className={buttonVariants({ variant: t.href === current ? "default" : "outline" })}>
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
