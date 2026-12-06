"use client";

import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

const dados = [
  { mes: "Out", entradas: 5200, saidas: 1400 },
  { mes: "Nov", entradas: 6100, saidas: 1900 },
  { mes: "Dez", entradas: 7944, saidas: 2115 },
];

const config = {
  entradas: { label: "Entradas", color: "var(--chart-1)" },
  saidas: { label: "Saídas", color: "var(--chart-2)" },
} satisfies ChartConfig;

export function GraficoExemplo() {
  return (
    <ChartContainer config={config} className="min-h-[220px] w-full">
      <BarChart data={dados}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="mes" tickLine={false} axisLine={false} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="entradas" fill="var(--color-entradas)" radius={4} maxBarSize={24} />
        <Bar dataKey="saidas" fill="var(--color-saidas)" radius={4} maxBarSize={24} />
      </BarChart>
    </ChartContainer>
  );
}
