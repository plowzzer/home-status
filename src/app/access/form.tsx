"use client";

import { useActionState, useEffect, useRef, useTransition, type FormEvent, type ReactNode } from "react";
import { Check, CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FormState } from "./state";
import { useCloseDrawer } from "@/components/form-drawer";
import { CopyButton } from "./copy-button";

export function Form({
  action,
  buttonLabel,
  children,
  variant = "default",
}: {
  action: (previous: FormState, data: FormData) => Promise<FormState>;
  buttonLabel: string;
  children: ReactNode;
  variant?: "default" | "outline" | "destructive";
}) {
  const [state, send, pendingAction] = useActionState(action, undefined);
  const [submitting, startTransition] = useTransition();
  const pending = pendingAction || submitting;
  const closeDrawer = useCloseDrawer();
  useEffect(() => {
    if (state?.done) closeDrawer?.();
  }, [state, closeDrawer]);
  // Deu certo: limpa o formulário, para um segundo clique não criar o mesmo registro de novo.
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state && !state.error) form.current?.reset();
  }, [state]);
  // Enviar por onSubmit, e não por `action`, evita que o React limpe o formulário depois de cada envio: num erro,
  // o que a pessoa marcou e digitou continua na tela (e o que o navegador envia continua igual ao que ela vê).
  // `method="post"` só impede que um envio antes de o JavaScript carregar vá por GET, com a senha na URL.
  // Esse envio antecipado não chega à ação: a página só recarrega e a pessoa precisa enviar de novo.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => send(data));
  }
  return (
    <form ref={form} method="post" onSubmit={onSubmit} className="flex flex-col gap-4">
      {children}
      {state?.error ? (
        <p role="alert" className="text-destructive flex items-start gap-2 text-sm font-semibold">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {state.error}
        </p>
      ) : null}
      {state?.warning ? (
        <p role="status" className="flex items-start gap-2 text-sm font-semibold text-[#006c10]">
          <Check className="mt-0.5 size-4 shrink-0" aria-hidden /> {state.warning}
        </p>
      ) : null}
      {state?.link ? (
        <div className="bg-muted flex items-center gap-2 rounded-md p-3 text-xs">
          <code className="min-w-0 flex-1 break-all">{state.link}</code>
          <CopyButton text={state.link} />
        </div>
      ) : null}
      <Button type="submit" size="lg" variant={variant} disabled={pending} className="h-11 rounded-md">
        {pending ? "Aguarde…" : buttonLabel}
      </Button>
    </form>
  );
}
