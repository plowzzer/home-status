"use client";

import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { Button } from "@/components/ui/button";

export function AbasExemplo() {
  return (
    <Tabs defaultValue="reservas">
      <TabsList
        aria-label="Exemplo de abas"
        className="inline-flex gap-1 rounded-full border bg-card p-1"
      >
        <TabsTab
          value="reservas"
          className="rounded-full px-4 py-2 text-sm font-semibold data-[selected]:bg-secondary data-[selected]:text-secondary-foreground"
        >
          Reservas
        </TabsTab>
        <TabsTab
          value="financeiro"
          className="rounded-full px-4 py-2 text-sm font-semibold data-[selected]:bg-secondary data-[selected]:text-secondary-foreground"
        >
          Financeiro
        </TabsTab>
      </TabsList>
      <TabsPanel value="reservas" className="mt-4">
        <Button>Nova reserva</Button>
      </TabsPanel>
      <TabsPanel value="financeiro" className="mt-4 text-muted-foreground">
        Painel do financeiro.
      </TabsPanel>
    </Tabs>
  );
}
