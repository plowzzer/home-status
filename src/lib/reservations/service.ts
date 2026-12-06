import { desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { note, channel, customer, property, reservation, user } from "@/db/schema";
import { can } from "@/lib/access/policies";
import { visibleProperty, invalid, notFound, noPermission, type Failure, type Actor } from "@/lib/calendar/service";
import type { DateString } from "@/lib/domain/dates";
import type { Canceller } from "@/lib/domain/cancellation";
import { fillTemplate, reservationValues } from "@/lib/domain/messages";
import { listTemplates } from "@/lib/messages/service";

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
  /** Equipe vê só o nome do cliente. */
  customer?: { id: number; name: string };
  /** Contato, documento, observação e a marca: só quem pode ler clientes. */
  customerDetails?: { contact: string; document: string; remarks: string; doNotAcceptAgain: boolean };
  grossAmountCents?: number;
  cancellation?: { cancelledBy: Canceller | null; date: DateString | null; retainedAmountCents?: number };
  notes?: ReservationNote[];
  /** Modelos do imóvel já preenchidos com os dados desta reserva, prontos para copiar. */
  messages?: { id: number; title: string; text: string }[];
};

export function getReservationDetail(db: Db, actor: Actor, id: number): { ok: true; reservation: ReservationDetail } | Failure {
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
  };
  if (withAmount) d.grossAmountCents = r.grossAmountCents;
  if (c && can(actor.role, "customer_name", "read")) d.customer = { id: c.id, name: c.name };
  if (c && can(actor.role, "customer", "read")) {
    d.customerDetails = { contact: c.contact, document: c.document, remarks: c.remarks, doNotAcceptAgain: c.doNotAcceptAgain };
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
      });
      d.messages = templates.templates.map((m) => ({ id: m.id, title: m.title, text: fillTemplate(m.text, values) }));
    }
  }
  return { ok: true, reservation: d };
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
