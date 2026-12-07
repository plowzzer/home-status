import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { Totals } from "@/lib/domain/finance";
import { formatCurrency } from "@/lib/domain/money";

const SECTIONS = [
  { href: "/financeiro", label: "Lançamentos" },
  { href: "/financeiro/relatorios", label: "Relatórios" },
  { href: "/financeiro/categorias", label: "Categorias e canais" },
] as const;

export function FinanceNav({ current }: { current: (typeof SECTIONS)[number]["href"] }) {
  return (
    <nav aria-label="Financeiro" className="flex flex-wrap gap-2">
      {SECTIONS.map((s) => (
        <Link key={s.href} href={s.href} aria-current={s.href === current ? "page" : undefined} className={buttonVariants({ variant: s.href === current ? "default" : "outline" })}>
          {s.label}
        </Link>
      ))}
    </nav>
  );
}

export function TotalsCards({ totals }: { totals: Totals }) {
  const cards = [
    { label: "Receitas", value: totals.revenueCents, hint: totals.feeCents ? `inclui ${formatCurrency(totals.feeCents)} retidos pelos canais` : null },
    { label: "Saídas", value: totals.expenseCents, hint: totals.feeCents ? `inclui ${formatCurrency(totals.feeCents)} de taxa` : null },
    { label: "Resultado", value: totals.resultCents, hint: "o que de fato entrou menos o que saiu" },
  ];
  return (
    <dl className="grid gap-3 sm:grid-cols-3">
      {cards.map((c) => (
        <div key={c.label} className="bg-card flex flex-col gap-1 rounded-lg border p-4">
          <dt className="text-muted-foreground text-sm font-semibold">{c.label}</dt>
          <dd className={`text-2xl font-extrabold tracking-tight ${c.value < 0 ? "text-destructive" : ""}`}>{formatCurrency(c.value)}</dd>
          {c.hint ? <dd className="text-muted-foreground text-xs">{c.hint}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
