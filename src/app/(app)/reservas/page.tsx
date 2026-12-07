import { ChannelIcon } from "@/components/channel-icon";
import { Suspense } from "react";
import Link from "next/link";
import { getDb } from "@/db/client";
import { buttonVariants } from "@/components/ui/button";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { channelIconsByName, listProperties, reservationChannels, todayOf } from "@/lib/calendar/service";
import { customerOptions } from "@/lib/customers/service";
import { CANCELLER_LABEL } from "@/lib/domain/cancellation";
import { formatDateBr, nightsBetween } from "@/lib/domain/dates";
import { formatCurrency } from "@/lib/domain/money";
import { listReservations, RESERVATION_SCOPES, type ReservationScope } from "@/lib/reservations/service";
import { NewReservation } from "./new-reservation";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

const SCOPE_LABEL: Record<ReservationScope, string> = { upcoming: "Próximas", past: "Passadas", cancelled: "Canceladas" };
const EMPTY: Record<ReservationScope, string> = {
  upcoming: "Nenhuma reserva a caminho.",
  past: "Nenhuma reserva passada.",
  cancelled: "Nenhuma desistência registrada.",
};

export default function Reservations({ searchParams }: PageProps<"/reservas">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

function href(scope: ReservationScope, property: number | "all"): string {
  const p = new URLSearchParams({ scope });
  if (property !== "all") p.set("property", String(property));
  return `/reservas?${p}`;
}

async function Content({ searchParams }: Pick<PageProps<"/reservas">, "searchParams">) {
  const u = await requireAccess("reservation");
  const role = u.role as Role;
  const db = getDb();
  const icons = channelIconsByName(db);
  const sp = await searchParams;
  const scopeParam = typeof sp.scope === "string" ? sp.scope : "";
  const scope = (RESERVATION_SCOPES as readonly string[]).includes(scopeParam) ? (scopeParam as ReservationScope) : "upcoming";
  const properties = listProperties(db, u, { includeInactive: true });
  const propertyParam = Number(typeof sp.property === "string" ? sp.property : "");
  const property = properties.find((i) => i.id === propertyParam)?.id;
  const today = todayOf(new Date());
  const result = listReservations(db, u, { scope, today, propertyId: property });
  const reservations = result.ok ? result.reservations : [];
  const canReserve = can(role, "reservation", "write");
  const active = properties.filter((i) => i.active);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-extrabold tracking-tight">Reservas</h1>
        {canReserve && active.length > 0 ? (
          <NewReservation
            properties={active}
            channels={reservationChannels(db)}
            customers={can(role, "customer", "read") ? customerOptions(db, u) : []}
            currentProperty={property}
            canSeeAmounts={can(role, "reservation_amounts", "read")}
            canPickCustomer={can(role, "customer", "read")}
            canCreateCustomer={can(role, "customer", "write")}
            canAddNote={can(role, "note", "write")}
          />
        ) : null}
      </div>

      <nav aria-label="Situação" className="flex flex-wrap gap-2">
        {RESERVATION_SCOPES.map((s) => (
          <Link key={s} href={href(s, property ?? "all")} aria-current={s === scope ? "page" : undefined} className={buttonVariants({ variant: s === scope ? "default" : "outline" })}>
            {SCOPE_LABEL[s]}
          </Link>
        ))}
      </nav>

      {properties.length > 1 ? (
        <nav aria-label="Imóveis" className="flex flex-wrap gap-2">
          <Link href={href(scope, "all")} aria-current={property === undefined ? "page" : undefined} className={buttonVariants({ variant: property === undefined ? "secondary" : "ghost", size: "sm" })}>
            Todos os imóveis
          </Link>
          {properties.map((i) => (
            <Link key={i.id} href={href(scope, i.id)} aria-current={i.id === property ? "page" : undefined} className={buttonVariants({ variant: i.id === property ? "secondary" : "ghost", size: "sm" })}>
              {i.name}
            </Link>
          ))}
        </nav>
      ) : null}

      {reservations.length === 0 ? (
        <p className="text-muted-foreground text-sm">{EMPTY[scope]}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {reservations.map((r) => {
            const nights = nightsBetween(r.checkIn, r.checkOut);
            return (
              <li key={r.id} className="bg-card flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {formatDateBr(r.checkIn)} → {formatDateBr(r.checkOut)} · {r.property.name}
                  </p>
                  <p className="text-muted-foreground">
                    {r.customer ? `${r.customer.name} · ` : ""}
                    <ChannelIcon icon={icons[r.channel]} className="mr-1 size-3.5 align-[-2px]" />{r.channel} · {nights} {nights === 1 ? "noite" : "noites"} · {r.guests} {r.guests === 1 ? "hóspede" : "hóspedes"}
                    {r.grossAmountCents !== undefined ? ` · ${formatCurrency(r.grossAmountCents)}` : ""}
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
            );
          })}
        </ul>
      )}
    </div>
  );
}
