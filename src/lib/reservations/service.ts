import { asc, desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { note, channel, customer, installment, property, reservation, user } from "@/db/schema";
import { can } from "@/lib/access/policies";
import { listProperties, reservationCodeError, todayOf, visibleProperty, invalid, notFound, noPermission, type Failure, type Actor } from "@/lib/calendar/service";
import type { DateString } from "@/lib/domain/dates";
import { normalizeReservationCode } from "@/lib/domain/external-ids";
import type { Canceller } from "@/lib/domain/cancellation";
import { guestListText, type Person } from "@/lib/domain/guests";
import { allocate, type AllocatedInstallment } from "@/lib/domain/installments";
import { fillTemplate, reservationValues } from "@/lib/domain/messages";
import { companionsOf, previousCompanions, type Companion } from "@/lib/guests/service";
import { listTemplates } from "@/lib/messages/service";
import { getReservationBalance } from "@/lib/finance/service";

// Tela de uma Reserva: reúne o que cada Papel pode ver. Cada bloco só existe no resultado se o Papel pode lê-lo,
// então nada sensível (valores, contato, desistência, anotações) chega ao HTML de quem não deve ver.

const MAX_NOTE_LENGTH = 2000;

export type ReservationNote = { id: number; text: string; author: string | null; createdAt: Date };

export type ReservationDetail = {
  id: number;
  property: { id: number; name: string; checkinTime: string; checkoutTime: string };
  channel: string;
  checkIn: DateString;
  checkOut: DateString;
  guests: number;
  cancelled: boolean;
  /** Código que o Canal deu à reserva; vazio = não informado. */
  externalCode: string;
  /** Equipe vê só o nome do cliente. */
  customer?: { id: number; name: string };
  /** Dados do cliente além do nome: só quem pode ler clientes. */
  customerDetails?: { phone: string; email: string; document: string; remarks: string; preferences: string; pet: string; doNotAcceptAgain: boolean };
  /** Lista de hóspedes: Equipe também lê, com documento e nascimento. */
  guestList?: {
    /** O Cliente, quando há um e ele vai se hospedar. */
    holder: Person | null;
    companions: Companion[];
    customerNotStaying: boolean;
    carPlate: string;
    carModel: string;
    /** Texto pronto do botão "Copiar lista". */
    text: string;
    /** Há acompanhantes numa estadia anterior para trazer (só para quem grava). */
    canRepeat: boolean;
  };
  grossAmountCents?: number;
  /** Quanto falta receber (negativo: veio a mais). Só para quem vê valores; os lançamentos ficam no Financeiro. */
  balanceCents?: number;
  /** Parcelas com a situação de cada uma, e o valor do mês. Só para quem vê valores; uma Desistência não as mostra. */
  installments?: AllocatedInstallment[];
  monthlyAmountCents?: number;
  cancellation?: { cancelledBy: Canceller | null; date: DateString | null; retainedAmountCents?: number };
  notes?: ReservationNote[];
  /** Modelos do imóvel já preenchidos com os dados desta reserva, prontos para copiar. */
  messages?: { id: number; title: string; text: string }[];
};

export function getReservationDetail(db: Db, actor: Actor, id: number, now = new Date()): { ok: true; reservation: ReservationDetail } | Failure {
  if (!can(actor.role, "reservation", "read")) return noPermission;
  const row = db
    .select({ r: reservation, prop: property, channel: channel.name, c: customer })
    .from(reservation)
    .innerJoin(property, eq(property.id, reservation.propertyId))
    .innerJoin(channel, eq(channel.id, reservation.channelId))
    .leftJoin(customer, eq(customer.id, reservation.customerId))
    .where(eq(reservation.id, id))
    .get();
  if (!row || !visibleProperty(db, actor, row.prop.id)) return notFound("Reserva");
  const { r, prop, c } = row;
  const withAmount = can(actor.role, "reservation_amounts", "read");

  const d: ReservationDetail = {
    id: r.id,
    property: { id: prop.id, name: prop.name, checkinTime: prop.defaultCheckinTime, checkoutTime: prop.defaultCheckoutTime },
    channel: row.channel,
    checkIn: r.checkIn,
    checkOut: r.checkOut,
    guests: r.guests,
    cancelled: r.state === "cancelled",
    externalCode: r.externalCode,
  };
  if (withAmount) {
    d.grossAmountCents = r.grossAmountCents;
    const balance = getReservationBalance(db, actor, r.id);
    if (balance.ok) {
      d.balanceCents = balance.balanceCents;
      if (!d.cancelled) {
        const rows = db
          .select({ dueDate: installment.dueDate, amountCents: installment.amountCents })
          .from(installment)
          .where(eq(installment.reservationId, id))
          .orderBy(asc(installment.dueDate), asc(installment.id))
          .all();
        d.installments = allocate(rows, r.grossAmountCents - balance.balanceCents, todayOf(now));
        d.monthlyAmountCents = r.monthlyAmountCents;
      }
    }
  }
  if (c && can(actor.role, "customer_name", "read")) d.customer = { id: c.id, name: c.name };
  if (c && can(actor.role, "customer", "read")) {
    d.customerDetails = { phone: c.phone, email: c.email, document: c.document, remarks: c.remarks, preferences: c.preferences, pet: c.pet, doNotAcceptAgain: c.doNotAcceptAgain };
  }
  const companions = companionsOf(db, r.id);
  if (can(actor.role, "guest_list", "read")) {
    const holder = c && !r.customerNotStaying ? { name: c.name, document: c.document, birthDate: c.birthDate } : null;
    const car = { carPlate: r.carPlate, carModel: r.carModel };
    d.guestList = {
      holder,
      companions,
      customerNotStaying: r.customerNotStaying,
      ...car,
      text: guestListText({
        propertyName: prop.name,
        checkIn: r.checkIn,
        checkOut: r.checkOut,
        checkinTime: prop.defaultCheckinTime,
        checkoutTime: prop.defaultCheckoutTime,
        people: holder ? [holder, ...companions] : companions,
        ...car,
      }),
      canRepeat: can(actor.role, "guest_list", "write") && companions.length === 0 && previousCompanions(db, actor, r.id).length > 0,
    };
  }
  if (d.cancelled && can(actor.role, "cancellation", "read")) {
    d.cancellation = { cancelledBy: r.cancelledBy, date: r.cancellationDate };
    if (withAmount) d.cancellation.retainedAmountCents = r.retainedAmountCents;
  }
  if (can(actor.role, "note", "read")) {
    d.notes = db
      .select({ id: note.id, text: note.text, createdAt: note.createdAt, author: user.name })
      .from(note)
      .leftJoin(user, eq(user.id, note.authorId))
      .where(eq(note.reservationId, id))
      .orderBy(desc(note.createdAt), desc(note.id))
      .all();
  }
  if (can(actor.role, "message", "read")) {
    const templates = listTemplates(db, actor, prop.id);
    if (templates.ok) {
      const values = reservationValues({
        customerName: c?.name ?? null,
        propertyName: prop.name,
        checkIn: r.checkIn,
        checkOut: r.checkOut,
        checkinTime: prop.defaultCheckinTime,
        checkoutTime: prop.defaultCheckoutTime,
        guests: r.guests,
        customer: c,
        customerNotStaying: r.customerNotStaying,
        companions,
        carPlate: r.carPlate,
        carModel: r.carModel,
      });
      d.messages = templates.templates.map((m) => ({ id: m.id, title: m.title, text: fillTemplate(m.text, values) }));
    }
  }
  return { ok: true, reservation: d };
}

export function setReservationCode(db: Db, actor: Actor, id: number, input: string): { ok: true } | Failure {
  if (!can(actor.role, "reservation", "write")) return noPermission;
  const r = db.select().from(reservation).where(eq(reservation.id, id)).get();
  if (!r || !visibleProperty(db, actor, r.propertyId)) return notFound("Reserva");
  const code = normalizeReservationCode(input);
  const error = reservationCodeError(db, r.channelId, code, id);
  if (error) return invalid(error);
  db.update(reservation).set({ externalCode: code }).where(eq(reservation.id, id)).run();
  return { ok: true };
}

export function addNote(db: Db, actor: Actor, reservationId: number, text: string, now = new Date()): { ok: true; id: number } | Failure {
  if (!can(actor.role, "note", "write")) return noPermission;
  const r = db.select().from(reservation).where(eq(reservation.id, reservationId)).get();
  if (!r || !visibleProperty(db, actor, r.propertyId)) return notFound("Reserva");
  const clean = text.trim();
  if (!clean) return invalid("Escreva a anotação.");
  if (clean.length > MAX_NOTE_LENGTH) return invalid(`A anotação pode ter no máximo ${MAX_NOTE_LENGTH} caracteres.`);
  const a = db.insert(note).values({ reservationId, text: clean, authorId: actor.id, createdAt: now }).returning().get();
  return { ok: true, id: a.id };
}

export function removeNote(db: Db, actor: Actor, id: number): { ok: true } | Failure {
  if (!can(actor.role, "note", "write")) return noPermission;
  const a = db.select().from(note).where(eq(note.id, id)).get();
  const r = a ? db.select().from(reservation).where(eq(reservation.id, a.reservationId)).get() : undefined;
  if (!a || !r || !visibleProperty(db, actor, r.propertyId)) return notFound("Anotação");
  db.delete(note).where(eq(note.id, id)).run();
  return { ok: true };
}

// ---------- lista de reservas ----------

export const RESERVATION_SCOPES = ["upcoming", "past", "cancelled"] as const;
export type ReservationScope = (typeof RESERVATION_SCOPES)[number];

export type ReservationListItem = {
  id: number;
  property: { id: number; name: string };
  channel: string;
  checkIn: DateString;
  checkOut: DateString;
  guests: number;
  /** Só vem para quem pode ver o nome do cliente. */
  customer?: { id: number; name: string };
  grossAmountCents?: number;
  cancellation?: { cancelledBy: Canceller | null; date: DateString | null; retainedAmountCents?: number };
};

/**
 * Reservas dos imóveis que o usuário pode ver.
 * "upcoming": confirmadas que ainda não terminaram, da mais próxima para a mais distante.
 * "past": confirmadas que já terminaram, da mais recente para a mais antiga.
 * "cancelled": as desistências, da mais recente para a mais antiga.
 */
export function listReservations(
  db: Db,
  actor: Actor,
  options: { scope: ReservationScope; today: DateString; propertyId?: number },
): { ok: true; reservations: ReservationListItem[] } | Failure {
  if (!can(actor.role, "reservation", "read")) return noPermission;
  const allowed = new Set(listProperties(db, actor, { includeInactive: true }).map((i) => i.id));
  const withAmount = can(actor.role, "reservation_amounts", "read");
  const withCustomer = can(actor.role, "customer_name", "read");
  const withCancellation = can(actor.role, "cancellation", "read");
  const rows = db
    .select({ r: reservation, prop: property.name, channel: channel.name, customerId: customer.id, customerName: customer.name })
    .from(reservation)
    .innerJoin(property, eq(property.id, reservation.propertyId))
    .innerJoin(channel, eq(channel.id, reservation.channelId))
    .leftJoin(customer, eq(customer.id, reservation.customerId))
    .orderBy(options.scope === "upcoming" ? asc(reservation.checkIn) : desc(reservation.checkIn), asc(reservation.id))
    .all()
    .filter(({ r }) => allowed.has(r.propertyId) && (options.propertyId === undefined || r.propertyId === options.propertyId))
    .filter(({ r }) => {
      if (options.scope === "cancelled") return r.state === "cancelled";
      if (r.state === "cancelled") return false;
      return options.scope === "upcoming" ? r.checkOut > options.today : r.checkOut <= options.today;
    });
  const reservations = rows.map(({ r, prop, channel: channelName, customerId, customerName }): ReservationListItem => {
    const item: ReservationListItem = { id: r.id, property: { id: r.propertyId, name: prop }, channel: channelName, checkIn: r.checkIn, checkOut: r.checkOut, guests: r.guests };
    if (withAmount) item.grossAmountCents = r.grossAmountCents;
    if (withCustomer && customerId !== null && customerName !== null) item.customer = { id: customerId, name: customerName };
    if (withCancellation && r.state === "cancelled") {
      item.cancellation = { cancelledBy: r.cancelledBy, date: r.cancellationDate };
      if (withAmount) item.cancellation.retainedAmountCents = r.retainedAmountCents;
    }
    return item;
  });
  return { ok: true, reservations };
}
