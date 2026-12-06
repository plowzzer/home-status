"use client";

import { useActionState, type ReactNode } from "react";
import { Check, CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { EstadoForm } from "./estado";
import { BotaoCopiar } from "./botao-copiar";

export function Formulario({
  action,
  rotuloBotao,
  children,
  variante = "default",
}: {
  action: (anterior: EstadoForm, dados: FormData) => Promise<EstadoForm>;
  rotuloBotao: string;
  children: ReactNode;
  variante?: "default" | "outline";
}) {
  const [estado, enviar, pendente] = useActionState(action, undefined);
  return (
    <form action={enviar} className="flex flex-col gap-4">
      {children}
      {estado?.erro ? (
        <p role="alert" className="text-destructive flex items-start gap-2 text-sm font-semibold">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {estado.erro}
        </p>
      ) : null}
      {estado?.aviso ? (
        <p role="status" className="flex items-start gap-2 text-sm font-semibold text-[#006c10]">
          <Check className="mt-0.5 size-4 shrink-0" aria-hidden /> {estado.aviso}
        </p>
      ) : null}
      {estado?.link ? (
        <div className="bg-muted flex items-center gap-2 rounded-md p-3 text-xs">
          <code className="min-w-0 flex-1 break-all">{estado.link}</code>
          <BotaoCopiar texto={estado.link} />
        </div>
      ) : null}
      <Button type="submit" size="lg" variant={variante} disabled={pendente} className="h-11 rounded-md">
        {pendente ? "Aguarde…" : rotuloBotao}
      </Button>
    </form>
  );
}
