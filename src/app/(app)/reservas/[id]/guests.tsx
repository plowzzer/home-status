import { History, Pencil, Trash2, UserPlus, Car } from "lucide-react";
import { Form } from "@/app/access/form";
import { CopyButton } from "@/app/access/copy-button";
import { addCompanionAction, removeCompanionAction, repeatCompanionsAction, saveStayDetailsAction, updateCompanionAction } from "@/app/reservation-actions/actions";
import { FormDrawer } from "@/components/form-drawer";
import { MaskedInput } from "@/components/masked-input";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import type { DateString } from "@/lib/domain/dates";
import { carLine, personLine, type Person } from "@/lib/domain/guests";
import type { ReservationDetail } from "@/lib/reservations/service";

/** Lista de hóspedes de uma Reserva: quem vai se hospedar e o carro. */
export function Guests({
  reservationId,
  checkIn,
  list,
  hasCustomer,
  cancelled,
  canEdit,
}: {
  reservationId: number;
  checkIn: DateString;
  list: NonNullable<ReservationDetail["guestList"]>;
  hasCustomer: boolean;
  cancelled: boolean;
  canEdit: boolean;
}) {
  const car = carLine(list.carPlate, list.carModel);
  const empty = !list.holder && list.companions.length === 0;
  return (
    <section aria-labelledby="hospedes" className="bg-card flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex items-center gap-2">
        <h2 id="hospedes" className="min-w-0 flex-1 font-bold">
          Lista de hóspedes
        </h2>
        {!cancelled && !empty ? <CopyButton text={list.text} label="Copiar lista" /> : null}
      </div>

      {empty ? <p className="text-muted-foreground text-sm">Ninguém anotado ainda.</p> : null}
      <ul className="flex flex-col divide-y text-sm">
        {list.holder ? (
          <li className="py-2">
            {personLine(list.holder, checkIn)} <span className="text-muted-foreground">· cliente</span>
          </li>
        ) : null}
        {list.companions.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
            <span className="min-w-0 flex-1">{personLine(p, checkIn)}</span>
            {canEdit ? (
              <>
                <FormDrawer trigger={<><Pencil aria-hidden /> Editar</>} title="Editar acompanhante" variant="ghost" size="sm">
                  <Form action={updateCompanionAction.bind(null, p.id)} buttonLabel="Salvar">
                    <PersonFields person={p} />
                  </Form>
                </FormDrawer>
                <form action={removeCompanionAction.bind(null, p.id)}>
                  <Button type="submit" variant="ghost" size="sm" aria-label={`Remover ${p.name}`}>
                    <Trash2 aria-hidden /> Remover
                  </Button>
                </form>
              </>
            ) : null}
          </li>
        ))}
      </ul>
      {list.customerNotStaying && hasCustomer ? <p className="text-muted-foreground text-sm">O cliente alugou, mas não vai se hospedar.</p> : null}
      {car ? <p className="text-sm">Carro: {car}</p> : null}

      {canEdit ? (
        <div className="flex flex-wrap gap-2">
          <FormDrawer trigger={<><UserPlus aria-hidden /> Adicionar acompanhante</>} title="Novo acompanhante" description="Só o nome é obrigatório." variant="outline" size="sm">
            <Form action={addCompanionAction.bind(null, reservationId)} buttonLabel="Adicionar">
              <PersonFields />
            </Form>
          </FormDrawer>
          {list.canRepeat ? (
            <form action={repeatCompanionsAction.bind(null, reservationId)}>
              <Button type="submit" variant="outline" size="sm">
                <History aria-hidden /> Repetir da última estadia
              </Button>
            </form>
          ) : null}
          <FormDrawer trigger={<><Car aria-hidden /> {hasCustomer ? "Carro e titular" : "Carro"}</>} title={hasCustomer ? "Carro e titular" : "Carro"} variant="outline" size="sm">
            <Form action={saveStayDetailsAction.bind(null, reservationId)} buttonLabel="Salvar">
              <Field label="Placa">
                <TextInput name="car_plate" defaultValue={list.carPlate} maxLength={20} />
              </Field>
              <Field label="Modelo e cor">
                <TextInput name="car_model" defaultValue={list.carModel} maxLength={60} />
              </Field>
              {hasCustomer ? (
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" name="not_staying" defaultChecked={list.customerNotStaying} className="size-4" />
                  O cliente não vai se hospedar
                </label>
              ) : list.customerNotStaying ? (
                <input type="hidden" name="not_staying" value="on" />
              ) : null}
            </Form>
          </FormDrawer>
        </div>
      ) : null}
    </section>
  );
}

function PersonFields({ person }: { person?: Person }) {
  return (
    <>
      <Field label="Nome">
        <TextInput name="name" defaultValue={person?.name} required maxLength={120} />
      </Field>
      <Field label="Documento (opcional)">
        <MaskedInput mask="document" name="document" defaultValue={person?.document} maxLength={40} placeholder="CPF ou passaporte" />
      </Field>
      <Field label="Nascimento (opcional)">
        <TextInput name="birthDate" type="date" defaultValue={person?.birthDate} />
      </Field>
    </>
  );
}
