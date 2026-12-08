"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { isDate } from "@/lib/domain/dates";
import { addMonths, installmentsTotal, monthlyInstallments, reschedule, type Installment } from "@/lib/domain/installments";
import { centsToField, formatCurrency, parseCurrency } from "@/lib/domain/money";

/** `text` é o que foi digitado no valor; sem ele, mostra `amountCents`. */
type Row = Installment & { text?: string };

const textOf = (row: Row) => row.text ?? centsToField(row.amountCents);

/**
 * Saída, valor e Parcelas de uma Reserva. Ao mudar a saída, a lista é recalculada a partir da última versão que a
 * pessoa editou, e não da tecla anterior: uma data digitada pela metade não apaga parcelas.
 */
export function StayFields({
  checkIn,
  checkOut: savedCheckOut,
  grossAmountCents,
  monthlyAmountCents,
  installments,
}: {
  checkIn: string;
  checkOut: string;
  grossAmountCents: number;
  monthlyAmountCents: number;
  installments: Installment[];
}) {
  const [checkOut, setCheckOut] = useState(savedCheckOut);
  const [base, setBase] = useState<{ rows: Row[]; from: string }>({ rows: installments, from: savedCheckOut });
  const [monthly, setMonthly] = useState(monthlyAmountCents ? centsToField(monthlyAmountCents) : "");
  const [isMonthly, setMonthlyOn] = useState(installments.length > 0);
  const [amount, setAmount] = useState(centsToField(grossAmountCents));

  const to = isDate(checkOut) && checkOut > checkIn ? checkOut : base.from;
  const monthlyCents = parseCurrency(monthly) ?? 0;
  const rows: Row[] = !isMonthly ? [] : to === base.from ? base.rows : reschedule(base.rows, { checkIn, from: base.from, to }, monthlyCents);
  const total = installmentsTotal(rows.map((r) => ({ ...r, amountCents: parseCurrency(textOf(r)) ?? 0 })));

  const edit = (next: Row[]) => setBase({ rows: next, from: to });
  const change = (index: number, patch: Partial<Row>) => edit(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  function toggle(on: boolean) {
    setMonthlyOn(on);
    // Desmarcar e marcar de novo não joga fora o que foi ajustado.
    if (on && base.rows.length === 0) setBase({ rows: monthlyInstallments(checkIn, to, monthlyCents), from: to });
  }

  function typeMonthly(value: string) {
    setMonthly(value);
    // Numa reserva que está virando mensal agora, o valor do mês preenche as parcelas cujo valor não foi digitado.
    const amountCents = parseCurrency(value) ?? 0;
    if (installments.length === 0) edit(rows.map((r) => (r.text === undefined ? { ...r, amountCents } : r)));
  }

  function add() {
    const last = rows.at(-1)?.dueDate;
    edit([...rows, { dueDate: last && isDate(last) ? addMonths(last, 1) : checkIn, amountCents: monthlyCents }]);
  }

  return (
    <>
      <Field label="Saída" hint="Entrada, imóvel e canal não mudam.">
        <TextInput name="checkOut" type="date" required value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
      </Field>

      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={isMonthly} onChange={(e) => toggle(e.target.checked)} className="size-4" />
        Pagamento mensal
      </label>

      {isMonthly ? (
        <>
          <Field label="Valor do mês (R$)" hint="Usado nos meses que forem acrescentados.">
            <TextInput name="monthly" inputMode="decimal" placeholder="0,00" value={monthly} onChange={(e) => typeMonthly(e.target.value)} />
          </Field>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm font-semibold">Parcelas</legend>
            {rows.map((row, i) => (
              <div key={i} className="flex items-center gap-2">
                <TextInput name="due" type="date" aria-label={`Vencimento da parcela ${i + 1}`} required value={row.dueDate} onChange={(e) => change(i, { dueDate: e.target.value })} />
                <TextInput
                  name="due_amount"
                  inputMode="decimal"
                  aria-label={`Valor da parcela ${i + 1} (R$)`}
                  required
                  value={textOf(row)}
                  onChange={(e) => change(i, { text: e.target.value })}
                />
                <Button type="button" variant="ghost" size="icon" aria-label={`Remover parcela ${i + 1}`} onClick={() => edit(rows.filter((_, j) => j !== i))}>
                  <Trash2 aria-hidden />
                </Button>
              </div>
            ))}
            <div>
              <Button type="button" variant="outline" size="sm" onClick={add}>
                <Plus aria-hidden /> Acrescentar parcela
              </Button>
            </div>
          </fieldset>
          <p aria-live="polite" className="bg-muted rounded-md p-3 text-sm">
            Valor bruto: <b>{formatCurrency(total)}</b> em {rows.length} {rows.length === 1 ? "parcela" : "parcelas"}
          </p>
          <input type="hidden" name="is_monthly" value="on" />
        </>
      ) : (
        <Field label="Valor bruto (R$)" hint={to === savedCheckOut ? undefined : "O valor não muda sozinho: confira se precisa."}>
          <TextInput name="amount" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
      )}
    </>
  );
}
