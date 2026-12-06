import { Suspense } from "react";
import { exigirPode } from "@/lib/acesso/sessao";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Painel() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const u = await exigirPode("painel");
  return (
    <div className="flex max-w-xl flex-col gap-3">
      <h1 className="text-2xl font-extrabold tracking-tight">Olá, {u.nome.split(" ")[0]}</h1>
      <p className="text-muted-foreground">
        O acesso por login está pronto. Imóveis, calendário e reservas chegam nas próximas fases.
      </p>
    </div>
  );
}
