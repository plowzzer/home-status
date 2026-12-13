"use client";

import { useState } from "react";
import { Field, TextInput } from "@/components/ui/field";
import { describeBalance } from "@/lib/domain/finance";
import { formatCurrency, parseCurrency } from "@/lib/domain/money";
import { MoneyInput } from "@/components/money-input";
import { DateInput } from "@/components/date-input";

/** Campos do "recebi o repasse", com o saldo que sobra enquanto se digita. */
export function PayoutFields({ today, balanceCents, cancelled }: { today: string; balanceCents: number; cancelled: boolean }) {
  const [received, setReceived] = useState("");
  const [fee, setFee] = useState("");
  const after = describeBalance(balanceCents - (parseCurrency(received) ?? 0) - (parseCurrency(fee) ?? 0), cancelled);
  return (
    <>
      <Field label="Valor que entrou na conta (R$)">
        <MoneyInput name="received" value={received} onChange={(e) => setReceived(e.target.value)} required />
      </Field>
      <Field label="Taxa da plataforma (R$)" hint="O que o canal reteve antes de repassar. 0,00: sem taxa.">
        <MoneyInput name="fee" value={fee} onChange={(e) => setFee(e.target.value)} />
      </Field>
      <Field label="Data em que entrou">
        <DateInput name="date" defaultValue={today} required />
      </Field>
      <Field label="Observação (opcional)">
        <TextInput name="note" maxLength={500} />
      </Field>
      <p aria-live="polite" className="bg-muted rounded-md p-3 text-sm">
        Depois deste repasse:{" "}
        <b>
          {after.label}
          {after.amountCents === null ? "" : ` ${formatCurrency(after.amountCents)}`}
        </b>
      </p>
    </>
  );
}
