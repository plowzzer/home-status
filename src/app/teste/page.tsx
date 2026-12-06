import { Suspense } from "react";
import { connection } from "next/server";
import { getDb } from "@/db/client";
import { lerInicios } from "@/db/migrar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AbasExemplo } from "./abas-exemplo";
import { GraficoExemplo } from "./grafico-exemplo";

async function InicioDoBanco() {
  await connection(); // leitura do banco é dinâmica: nunca entra no HTML pré-renderizado
  const inicios = lerInicios(getDb());
  return (
    <p>
      O servidor subiu <b data-testid="inicios">{inicios}</b> {inicios === 1 ? "vez" : "vezes"} com este banco.
    </p>
  );
}

export default function Teste() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-8">
      <h1 className="text-3xl font-extrabold tracking-tight">Tela de teste da Fase 0</h1>
      <Card>
        <CardHeader>
          <CardTitle>ui-sdk (abas)</CardTitle>
        </CardHeader>
        <CardContent>
          <AbasExemplo />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Gráfico do shadcn (Recharts)</CardTitle>
        </CardHeader>
        <CardContent>
          <GraficoExemplo />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Banco SQLite</CardTitle>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<p className="text-muted-foreground">Lendo o banco…</p>}>
            <InicioDoBanco />
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}
