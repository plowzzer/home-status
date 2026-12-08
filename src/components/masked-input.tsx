"use client";

import type { ComponentProps, FormEvent } from "react";
import { TextInput } from "@/components/ui/field";
import { maskDocument, maskPhone } from "@/lib/domain/masks";

const MASKS = { phone: maskPhone, document: maskDocument };

/** Campo de texto que aplica a máscara enquanto se digita, sem jogar o cursor para o fim. */
export function MaskedInput({ mask, defaultValue, ...props }: Omit<ComponentProps<"input">, "defaultValue" | "onInput"> & { mask: keyof typeof MASKS; defaultValue?: string }) {
  const apply = MASKS[mask];
  function onInput(event: FormEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const next = apply(input.value);
    if (next === input.value) return;
    // O cursor fica depois da mesma quantidade de dígitos de antes.
    const digitsBefore = input.value.slice(0, input.selectionStart ?? input.value.length).replace(/\D/g, "").length;
    input.value = next;
    let position = 0;
    for (let seen = 0; position < next.length && seen < digitsBefore; position++) if (/\d/.test(next[position])) seen++;
    input.setSelectionRange(position, position);
  }
  return <TextInput {...props} defaultValue={apply(defaultValue ?? "")} onInput={onInput} />;
}
