import { Plus } from "lucide-react";
import { Form } from "@/app/access/form";
import { createReservationAction } from "@/app/calendar-actions/actions";
import { CustomerPicker } from "@/components/customer-picker";
import { Field, SelectInput, TextInput } from "@/components/ui/field";
import { FormDrawer } from "@/components/form-drawer";
import type { VisibleProperty } from "@/lib/calendar/service";
import type { CustomerOption } from "@/lib/customers/service";

/** Botão "Nova reserva" e o painel lateral com o formulário. É o único lugar onde se lança uma reserva. */
export function NewReservation({
  properties,
  channels,
  customers,
  currentProperty,
  canSeeAmounts,
  canPickCustomer,
  canCreateCustomer,
  canAddNote,
}: {
  properties: VisibleProperty[];
  channels: { id: number; name: string }[];
  customers: CustomerOption[];
  currentProperty?: number;
  canSeeAmounts: boolean;
  canPickCustomer: boolean;
  canCreateCustomer: boolean;
  canAddNote: boolean;
}) {
  return (
    <FormDrawer trigger={<><Plus aria-hidden /> Nova reserva</>} title="Nova reserva" description="Datas, canal e, se quiser, o cliente.">
      <Form action={createReservationAction} buttonLabel="Lançar reserva">
        <Field label="Imóvel">
          <SelectInput name="property" defaultValue={currentProperty ?? properties[0]?.id}>
            {properties.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Canal">
          <SelectInput name="channel">
            {channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        {canPickCustomer ? <CustomerPicker options={customers} allowNew={canCreateCustomer} /> : null}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Entrada">
            <TextInput name="checkIn" type="date" required />
          </Field>
          <Field label="Saída">
            <TextInput name="checkOut" type="date" required />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Hóspedes">
            <TextInput name="guests" type="number" min={1} max={99} defaultValue={2} required />
          </Field>
          {canSeeAmounts ? (
            <Field label="Valor bruto (R$)" hint="Em branco: usa o preço do calendário.">
              <TextInput name="amount" inputMode="decimal" placeholder="sugerido" />
            </Field>
          ) : null}
        </div>
        {canAddNote ? (
          <Field label="Anotação (opcional)">
            <textarea
              name="note"
              rows={3}
              maxLength={2000}
              className="border-input bg-card focus-visible:ring-ring/40 w-full rounded-md border px-3.5 py-2.5 text-sm font-normal outline-none focus-visible:ring-4"
            />
          </Field>
        ) : null}
      </Form>
    </FormDrawer>
  );
}
