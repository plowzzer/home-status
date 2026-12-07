"use client";

import { useState } from "react";
import { Field, TextInput } from "@/components/ui/field";
import { describeBalance } from "@/lib/domain/finance";
import { formatCurrency, parseCurrency } from "@/lib/domain/money";

/** Campos do "recebi o repasse", com o saldo que sobra enquanto se digita. */
export function PayoutFields({ today, balanceCents, cancelled }: { today: string; balanceCents: number; cancelled: boolean }) {
  const [received, setReceived] = useState("");
  const [fee, setFee] = useState("");
  const after = describeBalance(balanceCents - (parseCurrency(received) ?? 0) - (parseCurrency(fee) ?? 0), cancelled);
  return (
    <>
      <Field label="Valor que entrou na conta (R$)">
        <TextInput name="received" inputMode="decimal" placeholder="0,00" value={received} onChange={(e) => setReceived(e.target.value)} required />
      </Field>
      <Field label="Taxa da plataforma (R$)" hint="O que o canal reteve antes de repassar. Em branco: sem taxa.">
        <TextInput name="fee" inputMode="decimal" placeholder="0,00" value={fee} onChange={(e) => setFee(e.target.value)} />
      </Field>
      <Field label="Data em que entrou">
        <TextInput name="date" type="date" defaultValue={today} required />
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
