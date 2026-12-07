import { Pencil, Plus, Trash2 } from "lucide-react";
import { Form } from "@/app/access/form";
import { createEntryAction, removeEntryAction, updateEntryAction } from "@/app/finance-actions/actions";
import { FormDrawer } from "@/components/form-drawer";
import { Button } from "@/components/ui/button";
import type { Entry } from "@/lib/finance/service";
import { EntryFields, type EntryFormOptions, type EntryInitial } from "./entry-fields";

export function NewEntry({
  options,
  initial,
  lockedReservation,
  label = "Novo lançamento",
  variant,
}: {
  options: EntryFormOptions;
  initial: EntryInitial;
  lockedReservation?: boolean;
  label?: string;
  variant?: "default" | "outline";
}) {
  return (
    <FormDrawer trigger={<><Plus aria-hidden /> {label}</>} title={label} description="Dinheiro que entrou ou saiu, na data em que isso aconteceu." variant={variant}>
      <Form action={createEntryAction} buttonLabel="Salvar lançamento">
        <EntryFields options={options} initial={initial} lockedReservation={lockedReservation} />
      </Form>
    </FormDrawer>
  );
}

export function EditEntry({ options, entry }: { options: EntryFormOptions; entry: Entry }) {
  return (
    <FormDrawer
      trigger={<><Pencil aria-hidden /> Editar<span className="sr-only"> {entry.category.name}</span></>}
      title="Editar lançamento"
      variant="outline"
      size="sm"
    >
      <div className="flex flex-col gap-4">
        <Form action={updateEntryAction.bind(null, entry.id)} buttonLabel="Salvar lançamento">
          <EntryFields
            options={options}
            initial={{
              date: entry.date,
              direction: entry.direction,
              categoryId: entry.category.id,
              amountCents: entry.amountCents,
              propertyId: entry.property?.id ?? null,
              reservationId: entry.reservation?.id ?? null,
              note: entry.note,
            }}
          />
        </Form>
        <form action={removeEntryAction.bind(null, entry.id)} className="border-t pt-4">
          <Button type="submit" variant="destructive">
            <Trash2 aria-hidden /> Remover lançamento
          </Button>
        </form>
      </div>
    </FormDrawer>
  );
}
