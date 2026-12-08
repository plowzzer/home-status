"use client";

import { Minus, Plus } from "lucide-react";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { NumberInput, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement } from "@ui-sdk/react/number-input";

const stepClass = "text-muted-foreground hover:bg-muted hover:text-foreground grid w-11 shrink-0 cursor-pointer place-items-center data-[disabled]:cursor-default data-[disabled]:opacity-40 aria-disabled:opacity-40";

/**
 * Campo de quantidade com botões de menos e mais. Usa o Field do ui-sdk, e não o nosso (que é um <label>):
 * dentro de um <label>, clicar no nome do campo acionaria o primeiro botão.
 */
export function NumberField({
  label,
  hint,
  ...props
}: {
  label: string;
  hint?: string;
  name: string;
  defaultValue?: number | null;
  min?: number;
  max?: number;
  step?: number;
  required?: boolean;
}) {
  return (
    <Field className="flex flex-col gap-1.5 text-sm font-semibold">
      <FieldLabel>{label}</FieldLabel>
      <NumberInput locale="pt-BR" {...props}>
        <NumberInputGroup className="border-input bg-card focus-within:ring-ring/40 flex h-11 overflow-hidden rounded-md border focus-within:ring-4">
          <NumberInputDecrement aria-label={`Diminuir ${label}`} className={stepClass}>
            <Minus className="size-4" aria-hidden />
          </NumberInputDecrement>
          <NumberInputControl className="w-full min-w-0 bg-transparent text-center text-sm font-normal outline-none" />
          <NumberInputIncrement aria-label={`Aumentar ${label}`} className={stepClass}>
            <Plus className="size-4" aria-hidden />
          </NumberInputIncrement>
        </NumberInputGroup>
      </NumberInput>
      {hint ? <FieldDescription className="text-muted-foreground text-xs font-normal">{hint}</FieldDescription> : null}
    </Field>
  );
}
