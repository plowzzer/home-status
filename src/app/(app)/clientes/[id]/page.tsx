import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { Form } from "@/app/access/form";
import { updateCustomerAction } from "@/app/reservation-actions/actions";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { customerProfile } from "@/lib/customers/service";
import { CANCELLER_LABEL } from "@/lib/domain/cancellation";
import { formatDateBr } from "@/lib/domain/dates";
import { formatCurrency } from "@/lib/domain/money";
import { CustomerFields } from "../customer-fields";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function CustomerPage({ params }: PageProps<"/clientes/[id]">) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<PageProps<"/clientes/[id]">, "params">) {
  const u = await requireAccess("customer");
  const role = u.role as Role;
  const { id } = await params;
  const profile = customerProfile(getDb(), u, Number(id));
  if (!profile.ok) notFound();
  const { customer, reservations } = profile;
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <div className="flex flex-col gap-1">
        <Link href="/clientes" className="text-primary text-sm font-semibold underline-offset-4 hover:underline">
          ← Clientes
        </Link>
        <h1 className="text-2xl font-extrabold tracking-tight">{customer.name}</h1>
      </div>

      {can(role, "customer", "write") ? (
        <section className="bg-card flex flex-col gap-4 rounded-lg border p-4" aria-labelledby="dados">
          <h2 id="dados" className="font-bold">
            Dados do cliente
          </h2>
          <Form action={updateCustomerAction.bind(null, customer.id)} buttonLabel="Salvar">
            <CustomerFields customer={customer} />
          </Form>
        </section>
      ) : null}

      <section aria-labelledby="historico" className="flex flex-col gap-2">
        <h2 id="historico" className="font-bold">
          Histórico de reservas
        </h2>
        {reservations.length === 0 ? (
          <p className="text-muted-foreground text-sm">Este cliente ainda não tem reservas.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {reservations.map((r) => (
              <li key={r.id} className={`bg-card flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm ${r.cancelled ? "opacity-70" : ""}`}>
                <div className="min-w-0 flex-1">
                  <p className={`font-semibold ${r.cancelled ? "line-through" : ""}`}>
                    {formatDateBr(r.checkIn)} → {formatDateBr(r.checkOut)} · {r.property}
                  </p>
                  <p className="text-muted-foreground">
                    {r.channel}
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
        )}
      </section>
    </div>
  );
}
