"use client";

import { useState } from "react";
import { Field, TextInput } from "@/components/ui/field";
import { MONDAY_FIRST, WEEKDAY_LABELS } from "@/lib/domain/dates";
import { parseRuleValue, previewRuleText, type RuleKind } from "@/lib/domain/price-rules";
import { MoneyInput } from "@/components/money-input";
import { DateInput } from "@/components/date-input";

/** Botão que marca uma opção (checkbox ou radio escondido dentro). */
const chip = (on: boolean) =>
  `has-[:focus-visible]:ring-ring/40 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border text-sm font-semibold has-[:focus-visible]:ring-4 ${
    on ? "border-primary bg-[#e6f0fc] text-[#0f4a96] shadow-[inset_0_0_0_1px_var(--primary)]" : "bg-card"
  }`;

export type RuleDefaults = { weekdays: number[]; kind: RuleKind; value: string };

/**
 * Campos de uma Regra de preço: dias da semana (checkboxes), preço fixo ou porcentagem, valor e "a partir de".
 * A prévia usa o Preço-base e mostra o valor da noite, como "R$ 172,38 para sextas e sábados".
 */
export function RuleFields({ basePriceCents, today, defaults }: { basePriceCents: number; today: string; defaults?: RuleDefaults }) {
  const [days, setDays] = useState<number[]>(defaults?.weekdays ?? [5, 6]);
  const [kind, setKind] = useState<RuleKind>(defaults?.kind ?? "percent");
  const [value, setValue] = useState(defaults?.value ?? "");
  const parsed = parseRuleValue(kind, value);
  const preview = parsed === null ? null : previewRuleText({ weekdays: days, kind, value: parsed }, basePriceCents);

  return (
    <>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Dias da semana</legend>
        <div className="flex flex-wrap gap-2">
          {MONDAY_FIRST.map((day) => {
            const on = days.includes(day);
            return (
              <label key={day} className={`${chip(on)} min-w-14 px-3`}>
                <input
                  type="checkbox"
                  name="weekday"
                  value={day}
                  checked={on}
                  onChange={() => setDays(on ? days.filter((x) => x !== day) : [...days, day])}
                  className="sr-only"
                />
                {WEEKDAY_LABELS[day]}
              </label>
            );
          })}
        </div>
        <span className="text-muted-foreground text-xs">A noite conta no dia em que começa: noite de sexta é a de sexta para sábado.</span>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Como muda o preço</legend>
        <div className="flex gap-2">
          {(
            [
              ["percent", "Porcentagem"],
              ["fixed", "Preço fixo"],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className={`${chip(kind === k)} px-5`}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => {
                  // "10" por cento não é R$ 0,10: trocar o tipo recomeça o valor.
                  setKind(k);
                  setValue(defaults?.kind === k ? defaults.value : "");
                }} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <Field
        label={kind === "percent" ? "Porcentagem sobre o preço-base" : "Preço da noite (R$)"}
        hint={kind === "percent" ? "Use um número inteiro: 10 para 10% a mais, -5 para 5% a menos." : "O valor da noite nesses dias."}
      >
        {kind === "percent" ? (
          <TextInput name="value" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} placeholder="10" required />
        ) : (
          <MoneyInput name="value" value={value} onChange={(e) => setValue(e.target.value)} required />
        )}
      </Field>
      {preview ? (
        <p role="status" className="bg-muted rounded-xl p-3 text-sm font-semibold">
          {preview}
        </p>
      ) : null}

      <Field label="A partir de" hint="Hoje ou depois. Vale para as reservas lançadas a partir desse dia.">
        <DateInput name="from" min={today} defaultValue={today} required />
      </Field>
    </>
  );
}
