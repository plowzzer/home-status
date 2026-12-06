import type { Db } from "@/db/client";
import { can } from "@/lib/access/policies";
import { listProperties, noPermission, periodCalendar, type Actor, type Failure } from "@/lib/calendar/service";
import type { DateString } from "@/lib/domain/dates";
import { buildWeek, weekStart, type Week, type WeekBlock, type WeekReservation } from "@/lib/domain/week";
import { addDays } from "@/lib/domain/dates";

/**
 * "Esta semana": a agenda dos imóveis que o usuário pode ver. Lê pelo calendário, então herda as mesmas regras de
 * visibilidade (a Equipe só vê os imóveis liberados, sem valores nem cliente além do nome).
 */
export function weekAgenda(db: Db, actor: Actor, today: DateString): { ok: true; week: Week } | Failure {
  if (!can(actor.role, "dashboard", "read")) return noPermission;
  const properties = listProperties(db, actor);
  const start = weekStart(today);
  const from = today < start ? today : start;
  const period = periodCalendar(db, actor, properties.map((p) => p.id), from, addDays(start, 7));

  // Só quem vê cliente e valor sabe o que falta numa reserva; para os demais, nada é "incompleto".
  const knowsMissing = can(actor.role, "customer", "read") && can(actor.role, "reservation_amounts", "read");

  const reservations: WeekReservation[] = period.properties.flatMap((p) =>
    p.reservations
      .filter((r) => !r.cancelled)
      .map((r) => ({
        id: r.id,
        propertyId: p.property.id,
        checkIn: r.checkIn,
        checkOut: r.checkOut,
        guests: r.guests,
        channel: r.channel,
        customerName: r.customer?.name,
        missing: { customer: knowsMissing && !r.customer, amount: knowsMissing && r.grossAmountCents === 0 },
      })),
  );
  const blocks: WeekBlock[] = period.properties.flatMap((p) =>
    p.blocks.map((b) => ({ id: b.id, propertyId: p.property.id, start: b.checkIn, end: b.checkOut, reason: b.reason })),
  );

  return {
    ok: true,
    week: buildWeek({
      today,
      properties: period.properties.map((p) => ({
        id: p.property.id,
        name: p.property.name,
        checkInTime: p.property.defaultCheckinTime,
        checkOutTime: p.property.defaultCheckoutTime,
      })),
      reservations,
      blocks,
    }),
  };
}
