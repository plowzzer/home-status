import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { getDb } from "@/db/client";
import { buttonVariants } from "@/components/ui/button";
import { requireAccess } from "@/lib/access/session";
import { todayOf } from "@/lib/calendar/service";
import { formatMonth, MONTH_NAMES, monthOfDate, parseMonth, shiftMonth, type Month } from "@/lib/domain/dates";
import { listEntries } from "@/lib/finance/service";
import { NewEntry } from "./entry-drawers";
import { EntryList } from "./entry-list";
import { entryFormOptions } from "./form-options";
import { FinanceNav, TotalsCards } from "./shared";
import { PageHeader } from "@/components/page-header";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Finance({ searchParams }: PageProps<"/financeiro">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

/** "geral" são os lançamentos sem imóvel; undefined, todos. */
type PropertyFilter = number | "geral" | undefined;

function href(month: Month, property: PropertyFilter): string {
  const p = new URLSearchParams({ month: formatMonth(month) });
  if (property !== undefined) p.set("property", String(property));
  return `/financeiro?${p}`;
}

async function Content({ searchParams }: Pick<PageProps<"/financeiro">, "searchParams">) {
  const u = await requireAccess("finance");
  const db = getDb();
  const sp = await searchParams;
  const today = todayOf(new Date());
  const month = parseMonth(typeof sp.month === "string" ? sp.month : null) ?? monthOfDate(today);
  const options = entryFormOptions(db, u);
  const property: PropertyFilter = sp.property === "geral" ? "geral" : options.properties.find((p) => String(p.id) === sp.property)?.id;
  const result = listEntries(db, u, { month, propertyId: property === "geral" ? null : property });
  if (!result.ok) notFound();

  const filters: { value: PropertyFilter; label: string }[] = [
    { value: undefined, label: "Todos" },
    ...options.properties.map((p) => ({ value: p.id, label: p.name })),
    { value: "geral" as const, label: "Geral" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Financeiro"
        trail={[{ label: "Financeiro" }]}
        actions={[
          {
            label: "Novo lançamento",
            icon: <Plus aria-hidden />,
            element: <NewEntry options={options} initial={{ date: today, direction: "out", propertyId: typeof property === "number" ? property : null }} />,
          },
        ]}
      />
      <FinanceNav current="/financeiro" />

      <div className="flex items-center gap-2">
        <Link href={href(shiftMonth(month, -1), property)} aria-label="Mês anterior" className={buttonVariants({ variant: "outline", size: "icon" })}>
          <ChevronLeft aria-hidden />
        </Link>
        <h2 className="min-w-44 text-center font-bold first-letter:uppercase">
          {MONTH_NAMES[month.month - 1]} de {month.year}
        </h2>
        <Link href={href(shiftMonth(month, 1), property)} aria-label="Próximo mês" className={buttonVariants({ variant: "outline", size: "icon" })}>
          <ChevronRight aria-hidden />
        </Link>
      </div>

      <nav aria-label="Imóveis" className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <Link key={f.label} href={href(month, f.value)} aria-current={f.value === property ? "page" : undefined} className={buttonVariants({ variant: f.value === property ? "secondary" : "ghost", size: "sm" })}>
            {f.label}
          </Link>
        ))}
      </nav>

      <TotalsCards totals={result.totals} />

      {result.entries.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nenhum lançamento neste mês.</p>
      ) : (
        <EntryList entries={result.entries} options={options} />
      )}
    </div>
  );
}
