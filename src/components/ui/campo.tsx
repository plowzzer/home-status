import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Campo({ rotulo, dica, children }: { rotulo: string; dica?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-semibold">
      {rotulo}
      {children}
      {dica ? <span className="text-muted-foreground text-xs font-normal">{dica}</span> : null}
    </label>
  );
}

export function Entrada({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "border-input bg-card focus-visible:ring-ring/40 h-11 w-full rounded-md border px-3.5 text-sm font-normal outline-none focus-visible:ring-4",
        className,
      )}
      {...props}
    />
  );
}

export function Seletor({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "border-input bg-card focus-visible:ring-ring/40 h-11 w-full rounded-md border px-3 text-sm font-normal outline-none focus-visible:ring-4",
        className,
      )}
      {...props}
    />
  );
}
