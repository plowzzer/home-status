import Link from "next/link";
import type { HeaderAction } from "@/components/header-actions";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";

const TABS = [
  { href: "/configuracoes/canais", label: "Canais" },
  { href: "/configuracoes/usuarios", label: "Usuários" },
  { href: "/configuracoes/backup", label: "Backup" },
  { href: "/configuracoes/claude", label: "Claude" },
  { href: "/conta", label: "Minha conta" },
] as const;

export function SettingsTabs({ current, actions }: { current: (typeof TABS)[number]["href"]; actions?: HeaderAction[] }) {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Configurações" trail={[{ label: "Configurações", href: "/configuracoes" }, { label: TABS.find((t) => t.href === current)!.label }]} actions={actions} />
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
