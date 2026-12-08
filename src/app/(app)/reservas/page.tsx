import { Suspense } from "react";
import Link from "next/link";
import { getDb } from "@/db/client";
import { buttonVariants } from "@/components/ui/button";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { channelIconsByName, listProperties, reservationChannels, todayOf } from "@/lib/calendar/service";
import { customerOptions } from "@/lib/customers/service";
import { groupByCheckInMonth } from "@/lib/domain/reservation-summary";
import { listReservations, RESERVATION_SCOPES, type ReservationScope } from "@/lib/reservations/service";
import { NewReservation } from "./new-reservation";
import { ReservationCard } from "./reservation-card";
import { PageHeader } from "@/components/page-header";
import { Plus } from "lucide-react";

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
  const showCustomer = can(role, "customer_name", "read");
  const active = properties.filter((i) => i.active);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Reservas"
        trail={[{ label: "Reservas" }]}
        actions={[
          canReserve &&
            active.length > 0 && {
              label: "Nova reserva",
              icon: <Plus aria-hidden />,
              element: (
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
              ),
            },
        ]}
      />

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
        <div className="flex flex-col gap-8">
          {groupByCheckInMonth(reservations).map((group) => (
            <section key={group.month} aria-labelledby={`month-${group.month}`} className="flex flex-col gap-3">
              <h2 id={`month-${group.month}`} className="flex items-baseline gap-2 border-b pb-2 text-lg font-bold tracking-tight">
                {group.label}
                <span className="text-muted-foreground text-sm font-normal">
                  {group.items.length} {group.items.length === 1 ? "reserva" : "reservas"}
                </span>
              </h2>
              <ul className="grid gap-3 lg:grid-cols-2">
                {group.items.map((r) => (
                  <ReservationCard key={r.id} reservation={r} channelIcon={icons[r.channel]} showCustomer={showCustomer} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
