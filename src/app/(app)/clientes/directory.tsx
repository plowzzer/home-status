import { ChannelIcon } from "@/components/channel-icon";
import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Plus, Search, TriangleAlert } from "lucide-react";
import { getDb } from "@/db/client";
import { Form } from "@/app/access/form";
import { createCustomerAction, updateCustomerAction } from "@/app/reservation-actions/actions";
import { channelClass } from "@/components/channel-style";
import { FormDrawer } from "@/components/form-drawer";
import { Button } from "@/components/ui/button";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { channelIconsByName, listProperties, reservationChannels } from "@/lib/calendar/service";
import { customerOptions, customerProfile, listCustomers, type Customer } from "@/lib/customers/service";
import { formatDateBr } from "@/lib/domain/dates";
import { maskDocument } from "@/lib/domain/masks";
import { Phone } from "@/components/phone";
import { CANCELLER_LABEL } from "@/lib/domain/cancellation";
import { formatCurrency } from "@/lib/domain/money";
import { formatShortPeriod } from "@/lib/domain/reservation-summary";
import { NewReservation } from "../reservas/new-reservation";
import { CustomerFields } from "./customer-fields";
import { PageHeader } from "@/components/page-header";

const card = "bg-card rounded-2xl border shadow-sm";

/** Os dados que só aparecem na ficha quando preenchidos. */
function extraDetails(c: Customer): [string, string][] {
  const rows: [string, string][] = [
    ["RG", c.idCard],
    ["Nascimento", c.birthDate && formatDateBr(c.birthDate)],
    ["Nacionalidade", c.nationality],
    ["Estado civil", c.maritalStatus],
    ["Profissão", c.occupation],
    ["Endereço", c.address],
    ["Cidade", c.city],
    ["Como conheceu", c.howFound],
    ["Preferências", c.preferences],
    ["Pet", c.pet],
  ];
  return rows.filter(([, value]) => value);
}

/**
 * Clientes em lista e detalhe lado a lado: busca e lista à esquerda, a ficha do selecionado à direita.
 * Sem seleção, abre o primeiro da lista. Usada por /clientes e por /clientes/[id], para o endereço de cada ficha continuar existindo.
 */
export async function CustomerDirectory({ selectedId, search }: { selectedId?: number; search: string }) {
  const u = await requireAccess("customer");
  const role = u.role as Role;
  const db = getDb();
  const icons = channelIconsByName(db);
  const result = listCustomers(db, u, search);
  const customers = result.ok ? result.customers : [];
  // Um cliente aberto pelo endereço continua na tela mesmo que a busca o esconda da lista.
  const shownId = selectedId ?? customers[0]?.id;
  const profile = shownId === undefined ? null : customerProfile(db, u, shownId);
  if (selectedId !== undefined && !profile?.ok) notFound();
  const detail = profile?.ok ? profile : null;
  const query = search ? `?q=${encodeURIComponent(search)}` : "";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Clientes"
        trail={selectedId !== undefined && detail ? [{ label: "Clientes", href: "/clientes" }, { label: detail.customer.name }] : [{ label: "Clientes" }]}
        description="Quem já se hospedou. Cliente é opcional em cada reserva."
        actions={[
          can(role, "customer", "write") && {
            label: "Novo cliente",
            icon: <Plus aria-hidden />,
            element: (
              <FormDrawer trigger={<><Plus aria-hidden /> Novo cliente</>} title="Novo cliente" description="Só o nome é obrigatório.">
                <Form action={createCustomerAction} buttonLabel="Cadastrar cliente">
                  <CustomerFields />
                </Form>
              </FormDrawer>
            ),
          },
        ]}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(16rem,22rem)_1fr]">
        <section className={`${card} overflow-hidden ${selectedId !== undefined ? "max-lg:hidden" : ""}`} aria-label="Lista de clientes">
          <form role="search" className="flex gap-2 p-3">
            <label className="relative flex-1">
              <span className="sr-only">Buscar por cliente ou acompanhante</span>
              <Search aria-hidden className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <input
                type="search"
                name="q"
                defaultValue={search}
                placeholder="Cliente ou acompanhante"
                className="border-input bg-card focus-visible:ring-ring/40 h-11 w-full rounded-md border pr-3 pl-9 text-sm outline-none focus-visible:ring-4"
              />
            </label>
            <Button type="submit" variant="outline" className="h-11">
              Buscar
            </Button>
          </form>
          {customers.length === 0 ? (
            <p className="text-muted-foreground border-t p-4 text-sm">{search ? "Nenhum cliente ou acompanhante com esse nome." : "Nenhum cliente cadastrado ainda."}</p>
          ) : (
            <ul>
              {customers.map((c) => {
                const on = c.id === shownId;
                return (
                  <li key={c.id}>
                    <Link
                      href={`/clientes/${c.id}${query}`}
                      aria-current={on ? "page" : undefined}
                      className={`flex min-h-14 flex-col justify-center gap-0.5 border-t px-4 py-2 hover:bg-secondary ${on ? "bg-[#e6f0fc] shadow-[inset_3px_0_0_var(--primary)]" : ""}`}
                    >
                      <span className="flex items-center gap-2 font-semibold">
                        <span className="min-w-0 flex-1 truncate">{c.name}</span>
                        {c.doNotAcceptAgain ? <TriangleAlert aria-label="Não aceitar de novo" className="text-destructive size-4 shrink-0" /> : null}
                      </span>
                      <span className="text-muted-foreground text-[13px]">
                        {c.topChannel ? `${c.topChannel} · ` : ""}
                        {c.stays} {c.stays === 1 ? "estadia" : "estadias"}
                      </span>
                      {c.companionMatch ? <span className="text-muted-foreground text-[13px]">Acompanhante: {c.companionMatch}</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {detail ? (
          <section className={`${card} flex flex-col gap-5 p-4 md:p-6 ${selectedId === undefined ? "max-lg:hidden" : ""}`} aria-labelledby="cliente">
            <div className="flex flex-wrap items-start gap-3">
              <h2 id="cliente" className="min-w-0 flex-1 basis-40 text-2xl font-extrabold tracking-tight">
                {detail.customer.name}
              </h2>
              <div className="ml-auto flex flex-wrap justify-end gap-2">
                {can(role, "customer", "write") ? (
                  <FormDrawer trigger={<><Pencil aria-hidden /> Editar cliente</>} title="Editar cliente" variant="outline" openParam="editar">
                    <Form action={updateCustomerAction.bind(null, detail.customer.id)} buttonLabel="Salvar">
                      <CustomerFields customer={detail.customer} />
                    </Form>
                  </FormDrawer>
                ) : null}
                {can(role, "reservation", "write") ? (
                  <NewReservation
                    properties={listProperties(db, u)}
                    channels={reservationChannels(db)}
                    customers={customerOptions(db, u)}
                    initialCustomer={detail.customer.id}
                    variant="outline"
                    canSeeAmounts={can(role, "reservation_amounts", "read")}
                    canPickCustomer
                    canCreateCustomer={can(role, "customer", "write")}
                    canAddNote={can(role, "note", "write")}
                  />
                ) : null}
              </div>
            </div>
            {detail.customer.doNotAcceptAgain ? (
              <p role="note" className="text-destructive flex items-start gap-2 rounded-xl border border-[#f0b9a8] bg-[#fff0e8] p-3 text-sm font-semibold">
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                Não aceitar de novo. Ao criar uma reserva para este cliente, o sistema avisa.
              </p>
            ) : null}

            <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-[9rem_1fr]">
              <dt className="text-muted-foreground">Canal mais usado</dt>
              <dd>
                {detail.topChannel ? (
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 text-xs leading-5 font-semibold ${channelClass(icons[detail.topChannel])}`}><ChannelIcon icon={icons[detail.topChannel]} className="size-3" />{detail.topChannel}</span>
                ) : (
                  "—"
                )}
              </dd>
              <dt className="text-muted-foreground">Telefone</dt>
              <dd>
                <Phone phone={detail.customer.phone} />
              </dd>
              <dt className="text-muted-foreground">E-mail</dt>
              <dd className="break-all">{detail.customer.email || "—"}</dd>
              <dt className="text-muted-foreground">Documento</dt>
              <dd>{maskDocument(detail.customer.document) || "—"}</dd>
              {extraDetails(detail.customer).map(([label, value]) => (
                <Fragment key={label}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="whitespace-pre-wrap">{value}</dd>
                </Fragment>
              ))}
              <dt className="text-muted-foreground">Observações</dt>
              <dd className="whitespace-pre-wrap">{detail.customer.remarks || "—"}</dd>
            </dl>

            <div className="flex flex-col gap-2">
              <h3 className="font-bold">Estadias</h3>
              {detail.reservations.length === 0 ? (
                <p className="text-muted-foreground text-sm">Este cliente ainda não tem reservas.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {detail.reservations.map((r) => (
                    <li key={r.id} className={`relative rounded-2xl border p-3 text-sm hover:bg-secondary ${r.cancelled ? "opacity-70" : ""}`}>
                      <Link href={`/reservas/${r.id}`} className={`font-semibold after:absolute after:inset-0 after:content-[''] ${r.cancelled ? "line-through" : ""}`}>
                        {formatShortPeriod(r.checkIn, r.checkOut)} {r.checkIn.slice(0, 4)} · {r.property}
                      </Link>
                      <p className="text-muted-foreground">
                        <ChannelIcon icon={icons[r.channel]} className="mr-1 size-3.5 align-[-2px]" />
                        {r.channel}
                        {r.grossAmountCents !== undefined ? ` · ${formatCurrency(r.grossAmountCents)}` : ""}
                        {r.cancelled ? " · cancelada" : ""}
                      </p>
                      {r.companions.length ? <p className="text-muted-foreground">Com {r.companions.join(", ")}</p> : null}
                      {r.cancellation ? (
                        <p className="text-muted-foreground">
                          Desistência: {r.cancellation.cancelledBy ? CANCELLER_LABEL[r.cancellation.cancelledBy] : "—"}
                          {r.cancellation.retainedAmountCents ? ` · retido ${formatCurrency(r.cancellation.retainedAmountCents)}` : ""}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ) : (
          <p className="text-muted-foreground text-sm">Cadastre um cliente para ver a ficha aqui.</p>
        )}
      </div>
    </div>
  );
}
