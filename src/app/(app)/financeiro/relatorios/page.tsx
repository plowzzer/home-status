import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { buttonVariants } from "@/components/ui/button";
import { requireAccess } from "@/lib/access/session";
import { todayOf } from "@/lib/calendar/service";
import { MONTH_NAMES } from "@/lib/domain/dates";
import { formatCurrency } from "@/lib/domain/money";
import { getReport } from "@/lib/finance/service";
import { FinanceNav, TotalsCards } from "../shared";
import { ChannelsChart, MonthsChart } from "./charts";
import { PageHeader } from "@/components/page-header";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Reports({ searchParams }: PageProps<"/financeiro/relatorios">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const shortMonth = (month: number) => MONTH_NAMES[month - 1].slice(0, 3);

function href(year: number, month: number | undefined): string {
  const p = new URLSearchParams({ year: String(year) });
  if (month !== undefined) p.set("month", String(month));
  return `/financeiro/relatorios?${p}`;
}

function Table({ head, rows, empty }: { head: string[]; rows: { key: string; label: ReactNode; values: number[]; current?: boolean }[]; empty?: string }) {
  if (rows.length === 0) return <p className="text-muted-foreground text-sm">{empty}</p>;
  return (
    <div className="bg-card overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="text-muted-foreground">
          <tr className="border-b">
            {head.map((h, i) => (
              <th key={h} scope="col" className={`px-3 py-2 font-semibold ${i === 0 ? "text-left" : "text-right"}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} aria-current={r.current ? "true" : undefined} className="aria-[current]:bg-secondary border-b last:border-b-0">
              <th scope="row" className="px-3 py-2 text-left font-semibold">
                {r.label}
              </th>
              {r.values.map((v, i) => (
                <td key={i} className={`px-3 py-2 text-right whitespace-nowrap tabular-nums ${v < 0 ? "text-destructive" : ""}`}>
                  {formatCurrency(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div>
        <h2 id={id} className="font-bold">
          {title}
        </h2>
        {hint ? <p className="text-muted-foreground text-sm">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/financeiro/relatorios">, "searchParams">) {
  const u = await requireAccess("finance");
  const sp = await searchParams;
  const today = todayOf(new Date());
  const currentYear = Number(today.slice(0, 4));
  const yearParam = typeof sp.year === "string" && /^\d{4}$/.test(sp.year) ? Number(sp.year) : currentYear;
  const monthParam = Number(typeof sp.month === "string" ? sp.month : "");
  const month = Number.isInteger(monthParam) && monthParam >= 1 && monthParam <= 12 ? monthParam : undefined;
  const report = getReport(getDb(), u, { year: yearParam, month });
  if (!report.ok) notFound();

  const years = [...new Set([...report.years, currentYear, yearParam])].sort((a, b) => b - a);
  const period = month === undefined ? `${yearParam}` : `${MONTH_NAMES[month - 1]} de ${yearParam}`;
  const empty = `Nada lançado em ${period}.`;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <PageHeader title="Financeiro" trail={[{ label: "Financeiro", href: "/financeiro" }, { label: "Relatórios" }]} />
        <FinanceNav current="/financeiro/relatorios" />
        <nav aria-label="Ano" className="flex flex-wrap gap-2">
          {years.map((y) => (
            <Link key={y} href={href(y, month)} aria-current={y === yearParam ? "page" : undefined} className={buttonVariants({ variant: y === yearParam ? "secondary" : "ghost", size: "sm" })}>
              {y}
            </Link>
          ))}
        </nav>
        <nav aria-label="Mês" className="flex flex-wrap gap-1">
          {[undefined, ...Array.from({ length: 12 }, (_, i) => i + 1)].map((m) => (
            <Link key={m ?? "all"} href={href(yearParam, m)} aria-current={m === month ? "page" : undefined} className={buttonVariants({ variant: m === month ? "secondary" : "ghost", size: "sm" })}>
              {m === undefined ? "Ano inteiro" : shortMonth(m)}
            </Link>
          ))}
        </nav>
      </div>

      <Section id="resumo" title={`Resumo de ${period}`}>
        <TotalsCards totals={report.totals} />
      </Section>

      <Section id="meses" title={`Resultado por mês em ${yearParam}`} hint="Cada lançamento conta no mês em que o dinheiro entrou ou saiu.">
        <div className="bg-card rounded-lg border p-3">
          <MonthsChart data={report.months.map((m) => ({ name: shortMonth(m.month), revenue: m.revenueCents, expense: m.expenseCents }))} />
        </div>
        <Table
          head={["Mês", "Receitas", "Saídas", "Resultado"]}
          rows={report.months.map((m) => ({
            key: String(m.month),
            label: (
              <Link href={href(yearParam, m.month)} className="text-primary underline-offset-4 hover:underline">
                {shortMonth(m.month)}
              </Link>
            ),
            values: [m.revenueCents, m.expenseCents, m.resultCents],
            current: m.month === month,
          }))}
        />
      </Section>

      <Section id="imoveis" title={`Por imóvel em ${period}`} hint="O que não tem imóvel fica em Geral, sem rateio.">
        <Table
          head={["Imóvel", "Receitas", "Saídas", "Resultado"]}
          empty={empty}
          rows={report.properties.map((p) => ({ key: String(p.id), label: p.name, values: [p.revenueCents, p.expenseCents, p.resultCents] }))}
        />
      </Section>

      <Section id="canais" title={`Por canal em ${period}`} hint="Só o que veio de reservas. Bruto é o repasse mais a taxa retida, menos devoluções.">
        {report.channels.length > 0 ? (
          <div className="bg-card rounded-lg border p-3">
            <ChannelsChart data={report.channels.map((c) => ({ name: c.channel, net: c.netCents, fee: c.feeCents }))} />
          </div>
        ) : null}
        <Table
          head={["Canal", "Bruto", "Taxa", "Líquido"]}
          empty={empty}
          rows={report.channels.map((c) => ({ key: c.channel, label: c.channel, values: [c.grossCents, c.feeCents, c.netCents] }))}
        />
      </Section>

      <Section id="categorias" title={`Despesas por categoria em ${period}`}>
        <Table head={["Categoria", "Valor"]} empty={empty} rows={report.expenses.map((e) => ({ key: e.category, label: e.category, values: [e.amountCents] }))} />
      </Section>
    </div>
  );
}
