import { Suspense } from "react";
import { requireAccess } from "@/lib/access/session";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Finance() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireAccess("finance");
  return (
    <div className="flex max-w-xl flex-col gap-3">
      <h1 className="text-2xl font-extrabold tracking-tight">Financeiro</h1>
      <p className="text-muted-foreground">Receitas e despesas entram na Fase 6. Esta tela já só abre para o Dono.</p>
    </div>
  );
}
