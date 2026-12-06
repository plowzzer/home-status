import Link from "next/link";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, TextInput, SelectInput } from "@/components/ui/field";
import { Form } from "@/app/access/form";
import {
  createAdjustmentAction,
  createBlockAction,
  createReservationAction,
  removeAdjustmentAction,
  removeBlockAction,
} from "@/app/calendar-actions/actions";
import { formatCurrency } from "@/lib/domain/money";
import { addDays, formatDateBr, type DateString } from "@/lib/domain/dates";
import { CANCELLER_LABEL } from "@/lib/domain/cancellation";
import type { CustomerOption } from "@/lib/customers/service";
import { CustomerPicker } from "@/components/customer-picker";
import type { Adjustment } from "@/lib/domain/prices";
import type { MonthBlock, VisibleProperty, MonthReservation } from "@/lib/calendar/service";

export type Abilities = { reserve: boolean; block: boolean; adjust: boolean; canSeeAmounts: boolean; pickCustomer: boolean; createCustomer: boolean };

function PropertySelect({ properties, current }: { properties: VisibleProperty[]; current: number }) {
  return (
    <Field label="Imóvel">
      <SelectInput name="property" defaultValue={current}>
        {properties.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
      </SelectInput>
    </Field>
  );
}

export function Panels({
  properties,
  currentProperty,
  channels,
  customers,
  day,
  abilities,
  reservationCount,
}: {
  properties: VisibleProperty[];
  currentProperty: number;
  channels: { id: number; name: string }[];
  customers: CustomerOption[];
  day?: DateString;
  abilities: Abilities;
  /** Muda a cada reserva lançada, para o formulário voltar vazio (sem repetir o cliente novo). */
  reservationCount: number;
}) {
  const key = `${currentProperty}-${day ?? ""}`;
  return (
    <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(18rem,1fr))]">
      {abilities.reserve ? (
        <section className="bg-card flex flex-col gap-4 rounded-lg border p-4" aria-labelledby="p-reserva">
          <h2 id="p-reserva" className="font-bold">
            Nova reserva
          </h2>
          <Form key={`r${key}-${reservationCount}`} action={createReservationAction} buttonLabel="Lançar reserva">
            <PropertySelect properties={properties} current={currentProperty} />
            <Field label="Canal">
              <SelectInput name="channel">
                {channels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectInput>
            </Field>
            {abilities.pickCustomer ? <CustomerPicker options={customers} allowNew={abilities.createCustomer} /> : null}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Entrada">
                <TextInput name="checkIn" type="date" defaultValue={day} required />
              </Field>
              <Field label="Saída">
                <TextInput name="checkOut" type="date" defaultValue={day ? addDays(day, 1) : undefined} required />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Hóspedes">
                <TextInput name="guests" type="number" min={1} max={99} defaultValue={2} required />
              </Field>
              {abilities.canSeeAmounts ? (
                <Field label="Valor bruto (R$)" hint="Em branco: usa o preço do calendário.">
                  <TextInput name="amount" inputMode="decimal" placeholder="sugerido" />
                </Field>
              ) : null}
            </div>
          </Form>
        </section>
      ) : null}

      {abilities.block ? (
        <section className="bg-card flex flex-col gap-4 rounded-lg border p-4" aria-labelledby="p-bloqueio">
          <h2 id="p-bloqueio" className="font-bold">
            Bloquear período
          </h2>
          <Form key={`b${key}`} action={createBlockAction} buttonLabel="Bloquear" variant="outline">
            <PropertySelect properties={properties} current={currentProperty} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Primeira noite">
                <TextInput name="first" type="date" defaultValue={day} required />
              </Field>
              <Field label="Última noite">
                <TextInput name="last" type="date" defaultValue={day} required />
              </Field>
            </div>
            <Field label="Motivo (opcional)">
              <TextInput name="reason" maxLength={200} placeholder="Obra, uso da família…" />
            </Field>
          </Form>
        </section>
      ) : null}

      {abilities.adjust ? (
        <section className="bg-card flex flex-col gap-4 rounded-lg border p-4" aria-labelledby="p-ajuste">
          <h2 id="p-ajuste" className="font-bold">
            Ajuste de preço
          </h2>
          <Form key={`a${key}`} action={createAdjustmentAction} buttonLabel="Salvar ajuste" variant="outline">
            <PropertySelect properties={properties} current={currentProperty} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Primeira noite">
                <TextInput name="first" type="date" defaultValue={day} required />
              </Field>
              <Field label="Última noite">
                <TextInput name="last" type="date" defaultValue={day} required />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Preço da noite (R$)">
                <TextInput name="price" inputMode="decimal" placeholder="450,00" required />
              </Field>
              <Field label="Estadia mínima">
                <TextInput name="minimum" type="number" min={1} placeholder="opcional" />
              </Field>
            </div>
          </Form>
        </section>
      ) : null}
    </div>
  );
}

export function MonthLists({
  reservations,
  blocks,
  adjustments,
  abilities,
}: {
  reservations: MonthReservation[];
  blocks: MonthBlock[];
  adjustments?: Adjustment[];
  abilities: Abilities;
}) {
  const empty = reservations.length === 0 && blocks.length === 0 && (adjustments?.length ?? 0) === 0;
  if (empty) return <p className="text-muted-foreground text-sm">Nada lançado neste mês para este imóvel.</p>;
  return (
    <div className="flex flex-col gap-6">
      {reservations.length > 0 ? (
        <section aria-labelledby="l-reservas" className="flex flex-col gap-2">
          <h2 id="l-reservas" className="font-bold">
            Reservas do mês
          </h2>
          <ul className="flex flex-col gap-2">
            {reservations.map((r) => (
              <li key={r.id} className={`bg-card flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm ${r.cancelled ? "opacity-70" : ""}`}>
                <div className="min-w-0 flex-1">
                  <p className={`font-semibold ${r.cancelled ? "line-through" : ""}`}>
                    {formatDateBr(r.checkIn)} → {formatDateBr(r.checkOut)}
                    {r.customer ? <span className="font-normal"> · {r.customer.name}</span> : null}
                  </p>
                  <p className="text-muted-foreground">
                    {r.channel} · {r.guests} {r.guests === 1 ? "hóspede" : "hóspedes"}
                    {r.grossAmountCents !== undefined ? ` · ${formatCurrency(r.grossAmountCents)}` : ""}
                    {r.cancelled ? " · cancelada" : ""}
                  </p>
                  {r.cancellation ? (
                    <p className="text-muted-foreground">
                      Desistência: {r.cancellation.cancelledBy ? CANCELLER_LABEL[r.cancellation.cancelledBy] : "—"}
                      {r.cancellation.date ? ` em ${formatDateBr(r.cancellation.date)}` : ""}
                      {r.cancellation.retainedAmountCents ? ` · retido ${formatCurrency(r.cancellation.retainedAmountCents)}` : ""}
                    </p>
                  ) : null}
                </div>
                <Link className="text-primary font-semibold underline" href={`/reservas/${r.id}`}>
                  Abrir
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {blocks.length > 0 ? (
        <section aria-labelledby="l-bloqueios" className="flex flex-col gap-2">
          <h2 id="l-bloqueios" className="font-bold">
            Bloqueios
          </h2>
          <ul className="flex flex-col gap-2">
            {blocks.map((b) => (
              <li key={b.id} className="bg-card flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {formatDateBr(b.checkIn)} → {formatDateBr(b.checkOut)}
                  </p>
                  <p className="text-muted-foreground">{b.reason || "Sem motivo"}</p>
                </div>
                {abilities.block ? (
                  <form action={removeBlockAction.bind(null, b.id)}>
                    <Button type="submit" variant="outline" size="sm">
                      <Trash2 aria-hidden /> Remover
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {adjustments && adjustments.length > 0 ? (
        <section aria-labelledby="l-ajustes" className="flex flex-col gap-2">
          <h2 id="l-ajustes" className="font-bold">
            Ajustes de preço
          </h2>
          <ul className="flex flex-col gap-2">
            {adjustments.map((a) => (
              <li key={a.id} className="bg-card flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {formatDateBr(a.start)} → {formatDateBr(a.end)}
                  </p>
                  <p className="text-muted-foreground">
                    {formatCurrency(a.priceCents)} a noite{a.minimumStay ? ` · mínimo ${a.minimumStay} noites` : ""}
                  </p>
                </div>
                {abilities.adjust ? (
                  <form action={removeAdjustmentAction.bind(null, a.id)}>
                    <Button type="submit" variant="outline" size="sm">
                      <Trash2 aria-hidden /> Remover
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
