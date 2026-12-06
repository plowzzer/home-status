import { Suspense } from "react";
import { Power, PowerOff } from "lucide-react";
import { getDb } from "@/db/client";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { Form } from "@/app/access/form";
import { togglePropertyAction, updatePropertyAction, createPropertyAction } from "@/app/calendar-actions/actions";
import { can, type Role } from "@/lib/access/policies";
import { listProperties, type VisibleProperty } from "@/lib/calendar/service";
import { requireAccess } from "@/lib/access/session";
import { formatCurrency } from "@/lib/domain/money";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Properties() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

function centsToField(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

function PropertyFields({ i, withPrice }: { i?: VisibleProperty; withPrice: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field label="Nome">
          <TextInput name="name" defaultValue={i?.name} required maxLength={120} />
        </Field>
      </div>
      <Field label="Check-in padrão">
        <TextInput name="checkin" type="time" defaultValue={i?.defaultCheckinTime ?? "15:00"} required />
      </Field>
      <Field label="Check-out padrão">
        <TextInput name="checkout" type="time" defaultValue={i?.defaultCheckoutTime ?? "11:00"} required />
      </Field>
      {withPrice ? (
        <Field label="Preço-base da noite (R$)" hint="Vale quando nenhum ajuste de preço se aplica.">
          <TextInput name="price" inputMode="decimal" defaultValue={i?.basePriceCents ? centsToField(i.basePriceCents) : ""} placeholder="350,00" required />
        </Field>
      ) : null}
    </div>
  );
}

async function Content() {
  const u = await requireAccess("property");
  const role = u.role as Role;
  const canEdit = can(role, "property", "write");
  const withPrice = can(role, "prices", "read");
  const properties = listProperties(getDb(), u, { includeInactive: canEdit });
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Imóveis</h1>

      {canEdit ? (
        <section className="bg-card flex flex-col gap-4 rounded-lg border p-5" aria-labelledby="new">
          <h2 id="new" className="font-bold">
            Cadastrar imóvel
          </h2>
          <Form action={createPropertyAction} buttonLabel="Cadastrar">
            <PropertyFields withPrice />
          </Form>
        </section>
      ) : null}

      {properties.length === 0 ? (
        <p className="text-muted-foreground">
          {canEdit ? "Nenhum imóvel ainda. Cadastre o primeiro acima." : "Nenhum imóvel liberado para você ainda. Peça ao Dono."}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {properties.map((i) => (
            <li key={i.id} className="bg-card flex flex-col gap-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {i.name}
                    {i.active ? "" : <span className="text-muted-foreground font-normal"> · desativado</span>}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    Check-in {i.defaultCheckinTime} · check-out {i.defaultCheckoutTime}
                    {i.basePriceCents !== undefined ? ` · ${formatCurrency(i.basePriceCents)} a noite` : ""}
                  </p>
                </div>
                {canEdit ? (
                  <form action={togglePropertyAction.bind(null, i.id, !i.active)}>
                    <Button type="submit" variant="outline" size="sm">
                      {i.active ? <PowerOff aria-hidden /> : <Power aria-hidden />}
                      {i.active ? "Desativar" : "Reativar"}
                    </Button>
                  </form>
                ) : null}
              </div>
              {canEdit ? (
                <details className="group">
                  <summary className="text-primary cursor-pointer text-sm font-semibold">Editar</summary>
                  <div className="pt-4">
                    <Form action={updatePropertyAction.bind(null, i.id)} buttonLabel="Salvar alterações" variant="outline">
                      <PropertyFields i={i} withPrice={withPrice} />
                    </Form>
                  </div>
                </details>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
