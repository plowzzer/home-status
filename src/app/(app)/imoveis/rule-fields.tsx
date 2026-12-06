"use client";

import { useState } from "react";
import { Field, TextInput } from "@/components/ui/field";
import { parseRuleValue, previewRuleText, type RuleKind } from "@/lib/domain/price-rules";

const DAYS = [
  { value: 1, label: "Seg" },
  { value: 2, label: "Ter" },
  { value: 3, label: "Qua" },
  { value: 4, label: "Qui" },
  { value: 5, label: "Sex" },
  { value: 6, label: "Sáb" },
  { value: 0, label: "Dom" },
];

export type RuleDefaults = { weekdays: number[]; kind: RuleKind; value: string };

/**
 * Campos de uma Regra de preço: dias da semana (checkboxes), preço fixo ou porcentagem, valor e "a partir de".
 * A prévia usa o Preço-base e mostra o valor da noite, como "R$ 172,38 para sextas e sábados".
 */
export function RuleFields({ basePriceCents, today, defaults, dateLabel = "A partir de" }: { basePriceCents: number; today: string; defaults?: RuleDefaults; dateLabel?: string }) {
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
          {DAYS.map((d) => {
            const on = days.includes(d.value);
            return (
              <label
                key={d.value}
                className={`has-[:focus-visible]:ring-ring/40 inline-flex min-h-11 min-w-14 cursor-pointer items-center justify-center rounded-xl border px-3 text-sm font-semibold has-[:focus-visible]:ring-4 ${
                  on ? "border-primary bg-[#e6f0fc] text-[#0f4a96] shadow-[inset_0_0_0_1px_var(--primary)]" : "bg-card"
                }`}
              >
                <input
                  type="checkbox"
                  name="weekday"
                  value={d.value}
                  checked={on}
                  onChange={() => setDays(on ? days.filter((x) => x !== d.value) : [...days, d.value])}
                  className="sr-only"
                />
                {d.label}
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
            <label
              key={k}
              className={`has-[:focus-visible]:ring-ring/40 inline-flex min-h-11 cursor-pointer items-center rounded-xl border px-5 text-sm font-semibold has-[:focus-visible]:ring-4 ${
                kind === k ? "border-primary bg-[#e6f0fc] text-[#0f4a96] shadow-[inset_0_0_0_1px_var(--primary)]" : "bg-card"
              }`}
            >
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <Field
        label={kind === "percent" ? "Porcentagem sobre o preço-base" : "Preço da noite (R$)"}
        hint={kind === "percent" ? "Use um número inteiro: 10 para 10% a mais, -5 para 5% a menos." : "O valor da noite nesses dias, no formato 450,00."}
      >
        <TextInput name="value" inputMode={kind === "percent" ? "numeric" : "decimal"} value={value} onChange={(e) => setValue(e.target.value)} placeholder={kind === "percent" ? "10" : "450,00"} required />
      </Field>
      {preview ? (
        <p role="status" className="bg-muted rounded-xl p-3 text-sm font-semibold">
          {preview}
        </p>
      ) : null}

      <Field label={dateLabel} hint="Hoje ou depois. Vale para as reservas lançadas a partir desse dia.">
        <TextInput name="from" type="date" min={today} defaultValue={today} required />
      </Field>
    </>
  );
}
