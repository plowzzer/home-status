import { Suspense } from "react";
import { requireAccess } from "@/lib/access/session";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Dashboard() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const u = await requireAccess("dashboard");
  return (
    <div className="flex max-w-xl flex-col gap-3">
      <h1 className="text-2xl font-extrabold tracking-tight">Olá, {u.name.split(" ")[0]}</h1>
      <p className="text-muted-foreground">
        O acesso por login está pronto. Imóveis, calendário e reservas chegam nas próximas fases.
      </p>
    </div>
  );
}
