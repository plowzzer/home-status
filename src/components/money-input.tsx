"use client";

import type { ChangeEvent, ClipboardEvent, ComponentProps, SyntheticEvent } from "react";
import { TextInput } from "@/components/ui/field";
import { maskMoney } from "@/lib/domain/masks";
import { centsToField, parseCurrency } from "@/lib/domain/money";

type Props = Omit<ComponentProps<"input">, "value" | "defaultValue" | "type" | "inputMode"> & {
  value?: string;
  defaultValue?: string;
  /** Pode ficar em branco (quando "em branco" quer dizer outra coisa que zero). */
  optional?: boolean;
};

// Os dígitos entram sempre pela direita: clicar ou andar com as setas não muda onde se digita.
function toEnd(event: SyntheticEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  const end = input.value.length;
  if (input.selectionStart === input.selectionEnd && input.selectionStart !== end) input.setSelectionRange(end, end);
}

// Um valor colado vale pelo que diz: "350" são R$ 350,00, e não os centavos de quem está digitando.
function paste(event: ClipboardEvent<HTMLInputElement>) {
  const cents = parseCurrency(event.clipboardData.getData("text"));
  if (cents === null) return;
  event.preventDefault();
  const input = event.currentTarget;
  // Pelo setter nativo mais o evento, para o React chamar o onChange.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, centsToField(cents));
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/** Campo de valor em reais: começa em 0,00 e é preenchido pelos centavos. Com `required`, o valor precisa ser maior que zero. */
export function MoneyInput({ value, defaultValue, optional = false, required, onChange, ...props }: Props) {
  function change(event: ChangeEvent<HTMLInputElement>) {
    event.target.value = maskMoney(event.target.value, optional);
    onChange?.(event);
  }
  return (
    <TextInput
      {...props}
      inputMode="numeric"
      required={required}
      // O campo nunca fica em branco, então `required` sozinho não barraria o 0,00.
      pattern={required ? ".*[1-9].*" : undefined}
      title={required ? "Informe um valor maior que zero." : undefined}
      {...(value === undefined ? { defaultValue: maskMoney(defaultValue ?? "", optional) } : { value: maskMoney(value, optional) })}
      onChange={change}
      onFocus={toEnd}
      onSelect={toEnd}
      onPaste={paste}
    />
  );
}
