"use client";

import { useActionState, useEffect, type ReactNode } from "react";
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
  variant?: "default" | "outline";
}) {
  const [state, send, pending] = useActionState(action, undefined);
  const closeDrawer = useCloseDrawer();
  useEffect(() => {
    if (state?.done) closeDrawer?.();
  }, [state, closeDrawer]);
  return (
    <form action={send} className="flex flex-col gap-4">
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
