import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-semibold">
      {label}
      {children}
      {hint ? <span className="text-muted-foreground text-xs font-normal">{hint}</span> : null}
    </label>
  );
}

export function TextInput({ className, ...props }: ComponentProps<"input">) {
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

export function SelectInput({ className, ...props }: ComponentProps<"select">) {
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
