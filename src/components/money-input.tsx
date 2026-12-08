"use client";

import type { ChangeEvent, ComponentProps, SyntheticEvent } from "react";
import { TextInput } from "@/components/ui/field";
import { maskMoney } from "@/lib/domain/masks";

type Props = Omit<ComponentProps<"input">, "value" | "defaultValue" | "type" | "inputMode"> & {
  value?: string;
  defaultValue?: string;
  /** Pode ficar em branco (quando "em branco" quer dizer outra coisa que zero). */
  optional?: boolean;
};

// Os dígitos entram sempre pela direita: um clique no meio do número não muda onde se digita.
function toEnd(event: SyntheticEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  if (input.selectionStart === input.selectionEnd) input.setSelectionRange(input.value.length, input.value.length);
}

/** Campo de valor em reais: começa em 0,00 e é preenchido pelos centavos. */
export function MoneyInput({ value, defaultValue, optional = false, onChange, ...props }: Props) {
  function change(event: ChangeEvent<HTMLInputElement>) {
    event.target.value = maskMoney(event.target.value, optional);
    onChange?.(event);
  }
  return (
    <TextInput
      {...props}
      inputMode="numeric"
      {...(value === undefined ? { defaultValue: maskMoney(defaultValue ?? "", optional) } : { value: maskMoney(value, optional) })}
      onChange={change}
      onFocus={toEnd}
      onClick={toEnd}
    />
  );
}
