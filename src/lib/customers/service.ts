import { asc, desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { channel, customer, property, reservation } from "@/db/schema";
import { can } from "@/lib/access/policies";
import { visibleProperty, invalid, notFound, noPermission, type Failure, type Actor } from "@/lib/calendar/service";
import { mostUsedChannel } from "@/lib/domain/customer-stats";
import { matchesName } from "@/lib/domain/search";
import type { DateString } from "@/lib/domain/dates";
import type { Canceller } from "@/lib/domain/cancellation";

// Cliente: contato, documento e observação só para quem tem o recurso "cliente" (Dono e Gestor).
// Equipe só enxerga o NOME do cliente, dentro da reserva (recurso "cliente_nome"), nunca aqui.

export type Customer = {
  id: number;
  name: string;
  contact: string;
  document: string;
  remarks: string;
  doNotAcceptAgain: boolean;
};

export type CustomerData = Omit<Customer, "id">;

const LIMITS = { name: 120, contact: 200, document: 40, remarks: 1000 };

function validateCustomer(d: CustomerData): string | null {
  if (!d.name.trim()) return "Informe o nome do cliente.";
  if (d.name.trim().length > LIMITS.name) return `O nome pode ter no máximo ${LIMITS.name} caracteres.`;
  if (d.contact.trim().length > LIMITS.contact) return `O contato pode ter no máximo ${LIMITS.contact} caracteres.`;
  if (d.document.trim().length > LIMITS.document) return `O documento pode ter no máximo ${LIMITS.document} caracteres.`;
  if (d.remarks.trim().length > LIMITS.remarks) return `A observação pode ter no máximo ${LIMITS.remarks} caracteres.`;
  return null;
}

const clean = (d: CustomerData): CustomerData => ({
  name: d.name.trim(),
  contact: d.contact.trim(),
  document: d.document.trim(),
  remarks: d.remarks.trim(),
  doNotAcceptAgain: d.doNotAcceptAgain,
});

export function createCustomer(db: Db, actor: Actor, d: CustomerData, now = new Date()): { ok: true; id: number } | Failure {
  if (!can(actor.role, "customer", "write")) return noPermission;
  const error = validateCustomer(d);
  if (error) return invalid(error);
  const c = db.insert(customer).values({ ...clean(d), createdAt: now }).returning().get();
  return { ok: true, id: c.id };
}

export function updateCustomer(db: Db, actor: Actor, id: number, d: CustomerData): { ok: true } | Failure {
  if (!can(actor.role, "customer", "write")) return noPermission;
  if (!db.select({ id: customer.id }).from(customer).where(eq(customer.id, id)).get()) return notFound("Cliente");
  const error = validateCustomer(d);
  if (error) return invalid(error);
  db.update(customer).set(clean(d)).where(eq(customer.id, id)).run();
  return { ok: true };
}

export type CustomerListItem = Customer & {
  /** Todas as reservas, inclusive as canceladas. */
  reservations: number;
  /** Estadias: reservas que não foram canceladas. */
  stays: number;
  topChannel: string | null;
};

/** Lista com busca por nome (sem acento, qualquer ordem das palavras). */
export function listCustomers(db: Db, actor: Actor, search = ""): { ok: true; customers: CustomerListItem[] } | Failure {
  if (!can(actor.role, "customer", "read")) return noPermission;
  const count = new Map<number, number>();
  const channelsByCustomer = new Map<number, string[]>(); // das estadias, da mais recente para a mais antiga
  const rows = db
    .select({ customerId: reservation.customerId, state: reservation.state, channel: channel.name })
    .from(reservation)
    .innerJoin(channel, eq(channel.id, reservation.channelId))
    .orderBy(desc(reservation.checkIn))
    .all();
  for (const r of rows) {
    if (r.customerId === null) continue;
    count.set(r.customerId, (count.get(r.customerId) ?? 0) + 1);
    if (r.state !== "cancelled") channelsByCustomer.set(r.customerId, [...(channelsByCustomer.get(r.customerId) ?? []), r.channel]);
  }
  const customers = db
    .select()
    .from(customer)
    .orderBy(asc(customer.name))
    .all()
    .filter((c) => matchesName(c.name, search))
    .map((c) => ({
      id: c.id,
      name: c.name,
      contact: c.contact,
      document: c.document,
      remarks: c.remarks,
      doNotAcceptAgain: c.doNotAcceptAgain,
      reservations: count.get(c.id) ?? 0,
      stays: channelsByCustomer.get(c.id)?.length ?? 0,
      topChannel: mostUsedChannel(channelsByCustomer.get(c.id) ?? []),
    }));
  return { ok: true, customers };
}

export type CustomerOption = { id: number; name: string; doNotAcceptAgain: boolean };

/** Só o que o seletor da reserva precisa: nome e a marca. Sem contato nem documento no navegador. */
export function customerOptions(db: Db, actor: Actor): CustomerOption[] {
  if (!can(actor.role, "customer", "read")) return [];
  return db
    .select({ id: customer.id, name: customer.name, doNotAcceptAgain: customer.doNotAcceptAgain })
    .from(customer)
    .orderBy(asc(customer.name))
    .all();
}

export type CustomerReservation = {
  id: number;
  property: string;
  channel: string;
  checkIn: DateString;
  checkOut: DateString;
  cancelled: boolean;
  cancellation?: { cancelledBy: Canceller | null; date: DateString | null; retainedAmountCents?: number };
  grossAmountCents?: number;
};

/** Ficha do cliente com o histórico de reservas, só nos imóveis que o usuário pode ver. */
export function customerProfile(db: Db, actor: Actor, id: number): ({ ok: true; customer: Customer; reservations: CustomerReservation[]; topChannel: string | null }) | Failure {
  if (!can(actor.role, "customer", "read")) return noPermission;
  const c = db.select().from(customer).where(eq(customer.id, id)).get();
  if (!c) return notFound("Cliente");
  const withAmount = can(actor.role, "reservation_amounts", "read");
  const reservations = db
    .select({ r: reservation, property: property.name, channel: channel.name })
    .from(reservation)
    .innerJoin(property, eq(property.id, reservation.propertyId))
    .innerJoin(channel, eq(channel.id, reservation.channelId))
    .where(eq(reservation.customerId, id))
    .orderBy(desc(reservation.checkIn))
    .all()
    .filter(({ r }) => visibleProperty(db, actor, r.propertyId))
    .map(({ r, property: propertyName, channel: channelName }): CustomerReservation => {
      const item: CustomerReservation = { id: r.id, property: propertyName, channel: channelName, checkIn: r.checkIn, checkOut: r.checkOut, cancelled: r.state === "cancelled" };
      if (withAmount) item.grossAmountCents = r.grossAmountCents;
      if (item.cancelled && can(actor.role, "cancellation", "read")) {
        item.cancellation = { cancelledBy: r.cancelledBy, date: r.cancellationDate };
        if (withAmount) item.cancellation.retainedAmountCents = r.retainedAmountCents;
      }
      return item;
    });
  return {
    ok: true,
    customer: { id: c.id, name: c.name, contact: c.contact, document: c.document, remarks: c.remarks, doNotAcceptAgain: c.doNotAcceptAgain },
    reservations,
    topChannel: mostUsedChannel(reservations.filter((r) => !r.cancelled).map((r) => r.channel)),
  };
}

/** Liga (ou desliga, com null) o Cliente de uma Reserva. Avisa se o cliente está marcado "não aceitar de novo". */
export function linkCustomer(db: Db, actor: Actor, reservationId: number, customerId: number | null): { ok: true; warning?: string } | Failure {
  if (!can(actor.role, "reservation", "write") || !can(actor.role, "customer", "read")) return noPermission;
  const r = db.select().from(reservation).where(eq(reservation.id, reservationId)).get();
  if (!r || !visibleProperty(db, actor, r.propertyId)) return notFound("Reserva");
  let warning: string | undefined;
  if (customerId !== null) {
    const c = db.select().from(customer).where(eq(customer.id, customerId)).get();
    if (!c) return notFound("Cliente");
    if (c.doNotAcceptAgain) warning = `Atenção: ${c.name} está marcado como "não aceitar de novo".`;
  }
  db.update(reservation).set({ customerId }).where(eq(reservation.id, reservationId)).run();
  return { ok: true, ...(warning ? { warning } : {}) };
}
