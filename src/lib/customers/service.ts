import { asc, desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { channel, companion, customer, property, reservation } from "@/db/schema";
import { can } from "@/lib/access/policies";
import { todayOf, visibleProperty, invalid, notFound, noPermission, type Failure, type Actor } from "@/lib/calendar/service";
import { mostUsedChannel } from "@/lib/domain/customer-stats";
import { maskDocument, maskPhone } from "@/lib/domain/masks";
import { matchesName } from "@/lib/domain/search";
import { isDate, type DateString } from "@/lib/domain/dates";
import { companionsOf, raiseGuestCount } from "@/lib/guests/service";
import type { Canceller } from "@/lib/domain/cancellation";

// Cliente: os dados só para quem tem o recurso "customer" (Dono e Gestor).
// Equipe só enxerga, dentro da reserva, o nome (e documento e nascimento na Lista de hóspedes), nunca aqui.

// Campos de texto opcionais (vazio = não informado), com o limite e como são chamados nas mensagens de erro.
const TEXT_FIELDS = {
  phone: [200, "O telefone"],
  email: [200, "O e-mail"],
  address: [300, "O endereço"],
  city: [80, "A cidade"],
  document: [40, "O documento"],
  idCard: [40, "O RG"],
  birthDate: [10, "A data de nascimento"],
  nationality: [60, "A nacionalidade"],
  maritalStatus: [40, "O estado civil"],
  occupation: [80, "A profissão"],
  howFound: [120, "O campo \"como conheceu\""],
  preferences: [1000, "O campo de preferências"],
  pet: [200, "O campo do pet"],
  remarks: [1000, "A observação"],
} as const satisfies Record<string, readonly [number, string]>;

type TextField = keyof typeof TEXT_FIELDS;
export const CUSTOMER_TEXT_FIELDS = Object.keys(TEXT_FIELDS) as TextField[];

export type CustomerData = { name: string; doNotAcceptAgain: boolean } & Record<TextField, string>;
export type Customer = CustomerData & { id: number };

const MAX_NAME_LENGTH = 120;

function validateCustomer(d: CustomerData, today: DateString): string | null {
  if (!d.name) return "Informe o nome do cliente.";
  if (d.name.length > MAX_NAME_LENGTH) return `O nome pode ter no máximo ${MAX_NAME_LENGTH} caracteres.`;
  for (const field of CUSTOMER_TEXT_FIELDS) {
    const [max, label] = TEXT_FIELDS[field];
    if (d[field].length > max) return `${label} pode ter no máximo ${max} caracteres.`;
  }
  if (d.birthDate && (!isDate(d.birthDate) || d.birthDate > today)) return "Informe uma data de nascimento válida.";
  return null;
}

function clean(d: CustomerData): CustomerData {
  const texts = Object.fromEntries(CUSTOMER_TEXT_FIELDS.map((f) => [f, d[f].trim()])) as Record<TextField, string>;
  return { ...texts, phone: maskPhone(texts.phone), document: maskDocument(texts.document), name: d.name.trim(), doNotAcceptAgain: d.doNotAcceptAgain };
}

function toCustomer(row: typeof customer.$inferSelect): Customer {
  const texts = Object.fromEntries(CUSTOMER_TEXT_FIELDS.map((f) => [f, row[f]])) as Record<TextField, string>;
  return { ...texts, id: row.id, name: row.name, doNotAcceptAgain: row.doNotAcceptAgain };
}

export function createCustomer(db: Db, actor: Actor, d: CustomerData, now = new Date()): { ok: true; id: number } | Failure {
  if (!can(actor.role, "customer", "write")) return noPermission;
  const data = clean(d);
  const error = validateCustomer(data, todayOf(now));
  if (error) return invalid(error);
  const c = db.insert(customer).values({ ...data, createdAt: now }).returning().get();
  return { ok: true, id: c.id };
}

export function updateCustomer(db: Db, actor: Actor, id: number, d: CustomerData, now = new Date()): { ok: true } | Failure {
  if (!can(actor.role, "customer", "write")) return noPermission;
  if (!db.select({ id: customer.id }).from(customer).where(eq(customer.id, id)).get()) return notFound("Cliente");
  const data = clean(d);
  const error = validateCustomer(data, todayOf(now));
  if (error) return invalid(error);
  db.update(customer).set(data).where(eq(customer.id, id)).run();
  return { ok: true };
}

export type CustomerListItem = Customer & {
  /** Todas as reservas, inclusive as canceladas. */
  reservations: number;
  /** Estadias: reservas que não foram canceladas. */
  stays: number;
  topChannel: string | null;
  /** Preenchido quando a busca achou o cliente pelo nome de um acompanhante dele, e não pelo próprio. */
  companionMatch: string | null;
};

/** Lista com busca pelo nome do cliente ou de um acompanhante dele (sem acento, qualquer ordem das palavras). */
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
  const companionMatches = new Map<number, string>();
  if (search.trim()) {
    const companions = db
      .select({ customerId: reservation.customerId, name: companion.name })
      .from(companion)
      .innerJoin(reservation, eq(reservation.id, companion.reservationId))
      .orderBy(desc(reservation.checkIn))
      .all();
    for (const p of companions) {
      if (p.customerId !== null && !companionMatches.has(p.customerId) && matchesName(p.name, search)) companionMatches.set(p.customerId, p.name);
    }
  }
  const customers = db
    .select()
    .from(customer)
    .orderBy(asc(customer.name))
    .all()
    .filter((c) => matchesName(c.name, search) || companionMatches.has(c.id))
    .map((c) => ({
      ...toCustomer(c),
      companionMatch: matchesName(c.name, search) ? null : (companionMatches.get(c.id) ?? null),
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
  /** Nomes dos acompanhantes daquela estadia. */
  companions: string[];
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
      const item: CustomerReservation = { id: r.id, property: propertyName, channel: channelName, checkIn: r.checkIn, checkOut: r.checkOut, cancelled: r.state === "cancelled", companions: companionsOf(db, r.id).map((p) => p.name) };
      if (withAmount) item.grossAmountCents = r.grossAmountCents;
      if (item.cancelled && can(actor.role, "cancellation", "read")) {
        item.cancellation = { cancelledBy: r.cancelledBy, date: r.cancellationDate };
        if (withAmount) item.cancellation.retainedAmountCents = r.retainedAmountCents;
      }
      return item;
    });
  return {
    ok: true,
    customer: toCustomer(c),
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
  db.transaction((tx) => {
    // A marca "não vai se hospedar" era sobre o Cliente anterior.
    const changed = customerId !== r.customerId ? { customerNotStaying: false } : {};
    tx.update(reservation).set({ customerId, ...changed }).where(eq(reservation.id, reservationId)).run();
    raiseGuestCount(tx as unknown as Db, reservationId);
  });
  return { ok: true, ...(warning ? { warning } : {}) };
}
