"use client";

import { useState } from "react";
import { Field, SelectInput, TextInput } from "@/components/ui/field";
import type { Direction } from "@/lib/domain/finance";
import { centsToField } from "@/lib/domain/money";
import { MoneyInput } from "@/components/money-input";
import { DateInput } from "@/components/date-input";

export type EntryFormOptions = {
  categories: { id: number; name: string; direction: Direction; system: string | null }[];
  properties: { id: number; name: string }[];
  reservations: { id: number; label: string }[];
};

export type EntryInitial = {
  date: string;
  direction: Direction;
  categoryId?: number;
  amountCents?: number;
  propertyId?: number | null;
  reservationId?: number | null;
  note?: string;
};

/** Campos de um Lançamento. Entrada ou saída só filtra as categorias: o sentido gravado é o da categoria. */
export function EntryFields({ options, initial, lockedReservation = false }: { options: EntryFormOptions; initial: EntryInitial; lockedReservation?: boolean }) {
  const [direction, setDirection] = useState<Direction>(initial.direction);
  const [categoryId, setCategoryId] = useState(String(initial.categoryId ?? ""));
  const [reservationId, setReservationId] = useState(String(initial.reservationId ?? ""));
  const categories = options.categories.filter((c) => c.direction === direction);
  const system = categories.find((c) => String(c.id) === categoryId)?.system;
  const needsReservation = system === "platform_fee" || system === "refund" || system === "extra";

  return (
    <>
      <fieldset className="flex gap-2">
        <legend className="mb-1.5 text-sm font-semibold">Tipo</legend>
        {(
          [
            ["out", "Saída"],
            ["in", "Entrada"],
          ] as const
        ).map(([value, label]) => (
          <label
            key={value}
            className="border-input has-checked:border-primary has-checked:bg-secondary has-focus-visible:ring-ring/40 flex h-11 flex-1 items-center justify-center rounded-md border text-sm font-semibold has-focus-visible:ring-4"
          >
            <input
              type="radio"
              name="direction"
              value={value}
              checked={direction === value}
              onChange={() => {
                setDirection(value);
                setCategoryId("");
              }}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </fieldset>
      <Field label="Categoria">
        <SelectInput name="category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
          <option value="">Escolha…</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectInput>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor (R$)">
          <MoneyInput name="amount" defaultValue={initial.amountCents === undefined ? "" : centsToField(initial.amountCents)} required />
        </Field>
        <Field label="Data">
          <DateInput name="date" defaultValue={initial.date} required />
        </Field>
      </div>
      {lockedReservation ? (
        <input type="hidden" name="reservation" value={reservationId} />
      ) : (
        <>
          <Field label="Reserva" hint={needsReservation ? "Obrigatória para essa categoria." : "Opcional."}>
            <SelectInput name="reservation" value={reservationId} onChange={(e) => setReservationId(e.target.value)} required={needsReservation}>
              <option value="">Nenhuma</option>
              {options.reservations.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </SelectInput>
          </Field>
          {reservationId === "" ? (
            <Field label="Imóvel" hint="Sem imóvel, entra como Geral.">
              <SelectInput name="property" defaultValue={initial.propertyId ?? ""}>
                <option value="">Geral</option>
                {options.properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </SelectInput>
            </Field>
          ) : (
            <p className="text-muted-foreground text-xs">O imóvel é o da reserva.</p>
          )}
        </>
      )}
      <Field label="Observação (opcional)">
        <TextInput name="note" maxLength={500} defaultValue={initial.note ?? ""} />
      </Field>
    </>
  );
}
