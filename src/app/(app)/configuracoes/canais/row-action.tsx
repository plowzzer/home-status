"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/app/access/state";

/** Botão de uma linha que pode ser recusado: o motivo aparece ao lado, em vez de nada acontecer. */
export function RowAction({ action, children }: { action: () => Promise<FormState>; children: ReactNode }) {
  const [state, send, pending] = useActionState<FormState>(action, undefined);
  return (
    <form action={send} className="contents">
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {children}
      </Button>
      {state?.error ? (
        <p role="alert" className="text-destructive order-last w-full text-xs font-semibold">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
