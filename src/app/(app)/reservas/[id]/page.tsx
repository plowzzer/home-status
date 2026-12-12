import { ChannelIcon } from "@/components/channel-icon";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, CalendarCog, Hash, MessageSquarePlus, Pencil, Trash2, UserPen } from "lucide-react";
import { getDb } from "@/db/client";
import { channelIconsByName, todayOf } from "@/lib/calendar/service";
import { Form } from "@/app/access/form";
import { FormDrawer } from "@/components/form-drawer";
import { CopyButton } from "@/app/access/copy-button";
import { addNoteAction, linkCustomerAction, registerCancellationAction, removeNoteAction, setReservationCodeAction, updateStayAction } from "@/app/reservation-actions/actions";
import { CustomerPicker } from "@/components/customer-picker";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, SelectInput, TextInput } from "@/components/ui/field";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { customerOptions } from "@/lib/customers/service";
import { getReservationDetail } from "@/lib/reservations/service";
import { CANCELLERS, CANCELLER_LABEL } from "@/lib/domain/cancellation";
import { formatDateBr, nightsBetween } from "@/lib/domain/dates";
import { formatCurrency } from "@/lib/domain/money";
import { maskDocument } from "@/lib/domain/masks";
import { Payment } from "./payment";
import { Guests } from "./guests";
import { StayFields } from "./stay-fields";
import { Phone } from "@/components/phone";
import { PageHeader } from "@/components/page-header";
import { MoneyInput } from "@/components/money-input";
import { DateInput } from "@/components/date-input";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function ReservationPage({ params }: PageProps<"/reservas/[id]">) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}

const dateTimeBr = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: process.env.TZ ?? "America/Sao_Paulo" });

async function Content({ params }: Pick<PageProps<"/reservas/[id]">, "params">) {
  const u = await requireAccess("reservation");
  const role = u.role as Role;
  const db = getDb();
  const icons = channelIconsByName(db);
  const { id } = await params;
  const result = getReservationDetail(db, u, Number(id));
  if (!result.ok) notFound();
  const r = result.reservation;
  const today = todayOf(new Date());
  const canLink = can(role, "reservation", "write") && can(role, "customer", "read");
  const canEditCustomer = Boolean(r.customer) && can(role, "customer", "read") && can(role, "customer", "write");
  const options = canLink ? customerOptions(db, u) : [];
  const nights = nightsBetween(r.checkIn, r.checkOut);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={`${r.property.name}: ${formatDateBr(r.checkIn)} → ${formatDateBr(r.checkOut)}`}
        trail={[{ label: "Reservas", href: "/reservas" }, { label: "Reserva" }]}
        actions={[
          !r.cancelled && can(role, "reservation", "write") && r.grossAmountCents !== undefined && r.installments && {
            label: "Mudar saída ou valor",
            icon: <CalendarCog aria-hidden />,
            element: (
              <FormDrawer trigger={<><CalendarCog aria-hidden /> Mudar saída ou valor</>} title="Mudar saída ou valor" description="Para quando a pessoa sai antes, fica mais ou muda o combinado." variant="outline">
                <Form action={updateStayAction.bind(null, r.id)} buttonLabel="Salvar mudança">
                  <StayFields
                    checkIn={r.checkIn}
                    checkOut={r.checkOut}
                    grossAmountCents={r.grossAmountCents}
                    monthlyAmountCents={r.monthlyAmountCents ?? 0}
                    installments={r.installments.map(({ dueDate, amountCents }) => ({ dueDate, amountCents }))}
                  />
                </Form>
              </FormDrawer>
            ),
          },
          !r.cancelled && can(role, "cancellation", "write") && {
            label: "Registrar desistência",
            icon: <Ban aria-hidden />,
            destructive: true,
            element: (
              <FormDrawer trigger={<><Ban aria-hidden /> Registrar desistência</>} title="Registrar desistência" description="A reserva fica marcada como cancelada e as datas voltam a ficar livres." variant="destructive">
                <Form action={registerCancellationAction.bind(null, r.id)} buttonLabel="Registrar desistência" variant="destructive">
                  <Field label="Quem desistiu">
                    <SelectInput name="cancelledBy" defaultValue="guest">
                      {CANCELLERS.map((c) => (
                        <option key={c} value={c}>
                          {CANCELLER_LABEL[c]}
                        </option>
                      ))}
                    </SelectInput>
                  </Field>
                  <Field label="Data da desistência">
                    <DateInput name="date" defaultValue={today} required />
                  </Field>
                  {r.grossAmountCents !== undefined ? (
                    <Field label="Valor retido (R$)" hint="0,00: nada retido.">
                      <MoneyInput name="retained" />
                    </Field>
                  ) : null}
                </Form>
              </FormDrawer>
            ),
          },
        ]}
        description={
          <div className="flex flex-col gap-1 text-sm">
            <p>
              {nights} {nights === 1 ? "noite" : "noites"} · {r.guests} {r.guests === 1 ? "hóspede" : "hóspedes"} · <ChannelIcon icon={icons[r.channel]} className="mr-1 size-3.5 align-[-2px]" />{r.channel} · check-in {r.property.checkinTime}, check-out {r.property.checkoutTime}
              {r.grossAmountCents !== undefined ? ` · ${formatCurrency(r.grossAmountCents)}` : ""}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {r.externalCode ? (
                <>
                  <span>
                    Código da reserva: <b>{r.externalCode}</b>
                  </span>
                  <CopyButton text={r.externalCode} />
                </>
              ) : null}
              {can(role, "reservation", "write") ? (
                <FormDrawer trigger={<><Hash aria-hidden /> {r.externalCode ? "Alterar código" : "Informar código da reserva"}</>} title="Código da reserva" description={`O código que o ${r.channel} dá a esta reserva.`} variant="outline" size="sm">
                  <Form action={setReservationCodeAction.bind(null, r.id)} buttonLabel="Salvar código">
                    <Field label="Código" hint="Em branco: apaga.">
                      <TextInput name="external_code" defaultValue={r.externalCode} maxLength={60} autoComplete="off" />
                    </Field>
                  </Form>
                </FormDrawer>
              ) : null}
            </div>
            <Link href={`/calendario?view=mes&month=${r.checkIn.slice(0, 7)}&imoveis=${r.property.id}`} className="text-primary w-fit font-semibold underline-offset-4 hover:underline">
              Ver no calendário
            </Link>
            {r.cancelled ? <p className="text-destructive font-semibold">Reserva cancelada: as datas estão livres.</p> : null}
          </div>
        }
      />

      <section aria-labelledby="cliente" className="bg-card flex flex-col gap-3 rounded-lg border p-4">
        <h2 id="cliente" className="font-bold">
          Cliente
        </h2>
        {r.customer ? (
          <p className="text-sm">
            {can(role, "customer", "read") ? (
              <Link href={`/clientes/${r.customer.id}`} className="text-primary font-semibold underline-offset-4 hover:underline">
                {r.customer.name}
              </Link>
            ) : (
              <span className="font-semibold">{r.customer.name}</span>
            )}
          </p>
        ) : (
          <p className="text-muted-foreground text-sm">Reserva sem cliente.</p>
        )}
        {r.customerDetails ? (
          <dl className="grid gap-1 text-sm sm:grid-cols-[8rem_1fr]">
            <dt className="text-muted-foreground">Telefone</dt>
            <dd>
              <Phone phone={r.customerDetails.phone} />
            </dd>
            <dt className="text-muted-foreground">E-mail</dt>
            <dd>{r.customerDetails.email || "—"}</dd>
            <dt className="text-muted-foreground">Documento</dt>
            <dd>{maskDocument(r.customerDetails.document) || "—"}</dd>
            <dt className="text-muted-foreground">Observação</dt>
            <dd className="whitespace-pre-wrap">{r.customerDetails.remarks || "—"}</dd>
            {r.customerDetails.preferences ? (
              <>
                <dt className="text-muted-foreground">Preferências</dt>
                <dd className="whitespace-pre-wrap">{r.customerDetails.preferences}</dd>
              </>
            ) : null}
            {r.customerDetails.pet ? (
              <>
                <dt className="text-muted-foreground">Pet</dt>
                <dd>{r.customerDetails.pet}</dd>
              </>
            ) : null}
            {r.customerDetails.doNotAcceptAgain ? (
              <dd className="text-destructive font-semibold sm:col-span-2">Marcado como &ldquo;não aceitar de novo&rdquo;.</dd>
            ) : null}
          </dl>
        ) : null}
        {canLink || canEditCustomer ? (
          <div className="flex flex-wrap gap-2">
            {canEditCustomer && r.customer ? (
              <Link href={`/clientes/${r.customer.id}?editar=1`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <Pencil aria-hidden /> Editar cliente
              </Link>
            ) : null}
            {canLink ? (
              <FormDrawer trigger={<><UserPen aria-hidden /> {r.customer ? "Trocar cliente" : "Escolher cliente"}</>} title="Cliente da reserva" description="Busque entre os clientes cadastrados." variant="outline" size="sm">
                <Form action={linkCustomerAction.bind(null, r.id)} buttonLabel="Salvar cliente da reserva">
                  <CustomerPicker options={options} initial={r.customer?.id ?? null} allowNew={false} />
                </Form>
              </FormDrawer>
            ) : null}
          </div>
        ) : null}
      </section>

      {r.guestList ? (
        <Guests reservationId={r.id} checkIn={r.checkIn} guests={r.guests} list={r.guestList} hasCustomer={Boolean(r.customer)} cancelled={r.cancelled} canEdit={can(role, "guest_list", "write")} />
      ) : null}

      {r.cancellation ? (
        <section aria-labelledby="desistencia" className="bg-card flex flex-col gap-1 rounded-lg border p-4 text-sm">
          <h2 id="desistencia" className="font-bold">
            Desistência
          </h2>
          <p>
            {r.cancellation.cancelledBy ? CANCELLER_LABEL[r.cancellation.cancelledBy] : "—"} desistiu
            {r.cancellation.date ? ` em ${formatDateBr(r.cancellation.date)}` : ""}.
          </p>
          {r.cancellation.retainedAmountCents !== undefined ? <p className="text-muted-foreground">Valor retido: {formatCurrency(r.cancellation.retainedAmountCents)}</p> : null}
        </section>
      ) : null}

      {r.balanceCents !== undefined ? <Payment db={db} actor={u} reservationId={r.id} balanceCents={r.balanceCents} cancelled={r.cancelled} today={today} installments={r.installments ?? []} /> : null}

      {r.notes ? (
        <section aria-labelledby="anotacoes" className="flex flex-col gap-3">
          <h2 id="anotacoes" className="font-bold">
            Anotações
          </h2>
          {r.notes.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nenhuma anotação ainda.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {r.notes.map((n) => (
                <li key={n.id} className="bg-card flex items-start gap-3 rounded-lg border p-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="whitespace-pre-wrap">{n.text}</p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {n.author ?? "Usuário removido"} · {dateTimeBr.format(n.createdAt)}
                    </p>
                  </div>
                  {can(role, "note", "write") ? (
                    <form action={removeNoteAction.bind(null, n.id)}>
                      <Button type="submit" variant="outline" size="sm">
                        <Trash2 aria-hidden /> Remover
                      </Button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {can(role, "note", "write") ? (
            <div>
              <FormDrawer trigger={<><MessageSquarePlus aria-hidden /> Nova anotação</>} title="Nova anotação" variant="outline" size="sm">
                <Form action={addNoteAction.bind(null, r.id)} buttonLabel="Salvar anotação">
                  <Field label="Anotação">
                    <textarea
                      name="text"
                      rows={5}
                      maxLength={2000}
                      required
                      className="border-input bg-card focus-visible:ring-ring/40 w-full rounded-md border px-3.5 py-2.5 text-sm font-normal outline-none focus-visible:ring-4"
                    />
                  </Field>
                </Form>
              </FormDrawer>
            </div>
          ) : null}
        </section>
      ) : null}

      {r.messages ? (
        <section aria-labelledby="mensagens" className="flex flex-col gap-3">
          <h2 id="mensagens" className="font-bold">
            Mensagens prontas
          </h2>
          {r.messages.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Este imóvel ainda não tem modelos. Crie um em{" "}
              <Link href="/modelos" className="text-primary font-semibold underline">
                Modelos
              </Link>
              .
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {r.messages.map((m) => (
                <li key={m.id} className="bg-card flex flex-col gap-2 rounded-lg border p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <p className="min-w-0 flex-1 font-semibold">{m.title}</p>
                    <CopyButton text={m.text} />
                  </div>
                  <p className="text-muted-foreground whitespace-pre-wrap">{m.text}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
