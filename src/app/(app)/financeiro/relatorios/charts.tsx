"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatCurrency } from "@/lib/domain/money";

const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const axisValue = (cents: number) => compact.format(cents / 100);

// A tabela ao lado de cada gráfico traz os mesmos números.
function MoneyBars({ data, config, stacked = false }: { data: Record<string, string | number>[]; config: ChartConfig; stacked?: boolean }) {
  const keys = Object.keys(config);
  return (
    <ChartContainer config={config} className="aspect-auto h-64 w-full">
      <BarChart data={data} accessibilityLayer barGap={2}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="name" tickLine={false} axisLine={false} />
        <YAxis tickFormatter={axisValue} tickLine={false} axisLine={false} width={52} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              formatter={(value, name) => (
                <span className="flex w-full items-center gap-2">
                  <i aria-hidden className="size-2.5 rounded-sm" style={{ background: `var(--color-${name})` }} />
                  {config[String(name)]?.label}
                  <b className="ml-auto pl-3 tabular-nums">{formatCurrency(Number(value))}</b>
                </span>
              )}
            />
          }
        />
        {/* Sem ordenar: a legenda segue a ordem das barras. */}
        <ChartLegend itemSorter={null} content={<ChartLegendContent />} />
        {keys.map((key, i) => (
          <Bar
            key={key}
            dataKey={key}
            fill={`var(--color-${key})`}
            stackId={stacked ? "total" : undefined}
            maxBarSize={24}
            // Só a ponta do dado é arredondada; entre pedaços empilhados fica um vão branco.
            radius={stacked && i < keys.length - 1 ? 0 : [4, 4, 0, 0]}
            stroke={stacked ? "var(--card)" : undefined}
            strokeWidth={stacked ? 2 : 0}
          />
        ))}
      </BarChart>
    </ChartContainer>
  );
}

export function MonthsChart({ data }: { data: { name: string; revenue: number; expense: number }[] }) {
  return <MoneyBars data={data} config={{ revenue: { label: "Receitas", color: "var(--chart-1)" }, expense: { label: "Saídas", color: "var(--chart-2)" } }} />;
}

export function ChannelsChart({ data }: { data: { name: string; net: number; fee: number }[] }) {
  return <MoneyBars data={data} stacked config={{ net: { label: "Líquido", color: "var(--chart-1)" }, fee: { label: "Taxa", color: "var(--chart-2)" } }} />;
}
