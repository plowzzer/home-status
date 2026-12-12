import { Ban, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, SelectInput, TextInput } from "@/components/ui/field";
import { FormDrawer } from "@/components/form-drawer";
import { Form } from "@/app/access/form";
import { createBlockAction, removeBlockAction } from "@/app/calendar-actions/actions";
import { formatDateBr } from "@/lib/domain/dates";
import type { MonthBlock, VisibleProperty } from "@/lib/calendar/service";
import { DateInput } from "@/components/date-input";

/** "Bloquear datas": as noites bloqueadas não aceitam reservas. */
export function BlockDrawer({ properties, currentProperty }: { properties: VisibleProperty[]; currentProperty?: number }) {
  return (
    <FormDrawer trigger={<><Ban aria-hidden /> Bloquear datas</>} title="Bloquear datas" description="As noites bloqueadas não aceitam reservas." variant="outline">
      <Form action={createBlockAction} buttonLabel="Bloquear">
        <Field label="Imóvel">
          <SelectInput name="property" defaultValue={currentProperty ?? properties[0]?.id}>
            {properties.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Primeira noite">
            <DateInput name="first" required />
          </Field>
          <Field label="Última noite">
            <DateInput name="last" required />
          </Field>
        </div>
        <Field label="Motivo (opcional)">
          <TextInput name="reason" maxLength={200} placeholder="Obra, uso da família…" />
        </Field>
      </Form>
    </FormDrawer>
  );
}

/** Bloqueios do período, com o botão de remover (a barra no calendário só mostra). */
export function BlockList({ blocks }: { blocks: (MonthBlock & { propertyName: string })[] }) {
  if (blocks.length === 0) return null;
  return (
    <section aria-labelledby="bloqueios" className="flex flex-col gap-2">
      <h2 id="bloqueios" className="font-bold">
        Bloqueios no período
      </h2>
      <ul className="flex flex-col gap-2">
        {blocks.map((b) => (
          <li key={b.id} className="bg-card flex flex-wrap items-center gap-3 rounded-2xl border p-3 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {b.propertyName}: {formatDateBr(b.checkIn)} → {formatDateBr(b.checkOut)}
              </p>
              <p className="text-muted-foreground">{b.reason || "Sem motivo"}</p>
            </div>
            <form action={removeBlockAction.bind(null, b.id)}>
              <Button type="submit" variant="outline" size="sm">
                <Trash2 aria-hidden /> Remover
              </Button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
