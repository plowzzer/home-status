import { Plus } from "lucide-react";
import { Form } from "@/app/access/form";
import { createReservationAction } from "@/app/calendar-actions/actions";
import { CustomerPicker } from "@/components/customer-picker";
import { Field } from "@/components/ui/field";
import { ReservationFields } from "./reservation-fields";
import { FormDrawer } from "@/components/form-drawer";
import type { ReservationChannel, VisibleProperty } from "@/lib/calendar/service";
import type { CustomerOption } from "@/lib/customers/service";

/** Botão "Nova reserva" e o painel lateral com o formulário. É o único lugar onde se lança uma reserva. */
export function NewReservation({
  properties,
  channels,
  customers,
  currentProperty,
  initialCustomer,
  variant,
  canSeeAmounts,
  canPickCustomer,
  canCreateCustomer,
  canAddNote,
}: {
  properties: VisibleProperty[];
  channels: ReservationChannel[];
  customers: CustomerOption[];
  currentProperty?: number;
  /** Cliente já escolhido ao abrir (a partir da ficha do cliente). */
  initialCustomer?: number;
  variant?: "default" | "outline";
  canSeeAmounts: boolean;
  canPickCustomer: boolean;
  canCreateCustomer: boolean;
  canAddNote: boolean;
}) {
  return (
    <FormDrawer trigger={<><Plus aria-hidden /> Nova reserva</>} title="Nova reserva" variant={variant} description="Datas, canal e, se quiser, o cliente.">
      <Form action={createReservationAction} buttonLabel="Lançar reserva">
        <ReservationFields
          properties={properties}
          channels={channels}
          currentProperty={currentProperty}
          canSeeAmounts={canSeeAmounts}
          customerSlot={canPickCustomer ? <CustomerPicker options={customers} initial={initialCustomer ?? null} allowNew={canCreateCustomer} /> : null}
          noteSlot={
            canAddNote ? (
              <Field label="Anotação (opcional)">
                <textarea
                  name="note"
                  rows={3}
                  maxLength={2000}
                  className="border-input bg-card focus-visible:ring-ring/40 w-full rounded-md border px-3.5 py-2.5 text-sm font-normal outline-none focus-visible:ring-4"
                />
              </Field>
            ) : null
          }
        />
      </Form>
    </FormDrawer>
  );
}
