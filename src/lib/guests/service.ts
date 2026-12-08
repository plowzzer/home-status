import { and, asc, desc, eq, lt, ne } from "drizzle-orm";
import type { Db } from "@/db/client";
import { companion, reservation } from "@/db/schema";
import { can } from "@/lib/access/policies";
import { todayOf, visibleProperty, invalid, notFound, noPermission, type Failure, type Actor } from "@/lib/calendar/service";
import { isDate } from "@/lib/domain/dates";
import { headcount, type Person } from "@/lib/domain/guests";
import { maskDocument } from "@/lib/domain/masks";

// Lista de hóspedes: Acompanhantes, carro e se o Cliente vai se hospedar.
// Todos os Papéis leem (recurso "guest_list"); quem grava é quem grava a Reserva.

export type Companion = Person & { id: number };

const MAX_COMPANIONS = 98; // com o Cliente, o limite de 99 hóspedes de uma Reserva
const LIMITS = { name: 120, document: 40, carPlate: 20, carModel: 60 };

export function companionsOf(db: Db, reservationId: number): Companion[] {
  return db
    .select({ id: companion.id, name: companion.name, document: companion.document, birthDate: companion.birthDate })
    .from(companion)
    .where(eq(companion.reservationId, reservationId))
    .orderBy(asc(companion.id))
    .all();
}

/** O número de hóspedes da Reserva nunca é menor que o de pessoas na lista. Só sobe, nunca desce. */
export function raiseGuestCount(db: Db, reservationId: number): void {
  const r = db.select().from(reservation).where(eq(reservation.id, reservationId)).get();
  if (!r) return;
  const total = headcount({ hasCustomer: r.customerId !== null, customerNotStaying: r.customerNotStaying, companions: companionsOf(db, reservationId).length });
  if (total > r.guests) db.update(reservation).set({ guests: total }).where(eq(reservation.id, reservationId)).run();
}

function editableReservation(db: Db, actor: Actor, reservationId: number) {
  if (!can(actor.role, "guest_list", "write")) return noPermission;
  const r = db.select().from(reservation).where(eq(reservation.id, reservationId)).get();
  if (!r || !visibleProperty(db, actor, r.propertyId)) return notFound("Reserva");
  return { ok: true as const, r };
}

const cleanPerson = (d: Person): Person => ({ name: d.name.trim(), document: maskDocument(d.document.trim()), birthDate: d.birthDate.trim() });

function validatePerson(d: Person, today: string): string | null {
  if (!d.name) return "Informe o nome do acompanhante.";
  if (d.name.length > LIMITS.name) return `O nome pode ter no máximo ${LIMITS.name} caracteres.`;
  if (d.document.length > LIMITS.document) return `O documento pode ter no máximo ${LIMITS.document} caracteres.`;
  if (d.birthDate && (!isDate(d.birthDate) || d.birthDate > today)) return "Informe uma data de nascimento válida.";
  return null;
}

export function addCompanion(db: Db, actor: Actor, reservationId: number, data: Person, now = new Date()): { ok: true; id: number } | Failure {
  const found = editableReservation(db, actor, reservationId);
  if (!found.ok) return found;
  const d = cleanPerson(data);
  const error = validatePerson(d, todayOf(now));
  if (error) return invalid(error);
  if (companionsOf(db, reservationId).length >= MAX_COMPANIONS) return invalid("A lista chegou ao limite de acompanhantes.");
  return db.transaction((tx) => {
    const c = tx.insert(companion).values({ reservationId, ...d }).returning().get();
    raiseGuestCount(tx as unknown as Db, reservationId);
    return { ok: true as const, id: c.id };
  });
}

export function updateCompanion(db: Db, actor: Actor, id: number, data: Person, now = new Date()): { ok: true } | Failure {
  const current = db.select().from(companion).where(eq(companion.id, id)).get();
  const found = editableReservation(db, actor, current?.reservationId ?? 0);
  if (!found.ok) return found;
  const d = cleanPerson(data);
  const error = validatePerson(d, todayOf(now));
  if (error) return invalid(error);
  db.update(companion).set(d).where(eq(companion.id, id)).run();
  return { ok: true };
}

export function removeCompanion(db: Db, actor: Actor, id: number): { ok: true } | Failure {
  const current = db.select().from(companion).where(eq(companion.id, id)).get();
  const found = editableReservation(db, actor, current?.reservationId ?? 0);
  if (!found.ok) return found;
  db.delete(companion).where(eq(companion.id, id)).run();
  return { ok: true };
}

export type StayDetails = {
  carPlate: string;
  carModel: string;
  customerNotStaying: boolean;
  /** O número de hóspedes da Reserva. Ausente = não mexer. */
  guests?: number;
};

export function saveStayDetails(db: Db, actor: Actor, reservationId: number, d: StayDetails): { ok: true } | Failure {
  const found = editableReservation(db, actor, reservationId);
  if (!found.ok) return found;
  const carPlate = d.carPlate.trim().toUpperCase();
  const carModel = d.carModel.trim();
  if (carPlate.length > LIMITS.carPlate) return invalid(`A placa pode ter no máximo ${LIMITS.carPlate} caracteres.`);
  if (carModel.length > LIMITS.carModel) return invalid(`O modelo do carro pode ter no máximo ${LIMITS.carModel} caracteres.`);
  // Só quando a pessoa mudou o número: mantido como estava, ele ainda sobe sozinho se o titular voltar para a lista.
  const guests = d.guests === found.r.guests ? undefined : d.guests;
  if (guests !== undefined) {
    if (!Number.isInteger(guests) || guests < 1 || guests > 99) return invalid("Informe o número de hóspedes (1 a 99).");
    const named = headcount({ hasCustomer: found.r.customerId !== null, customerNotStaying: d.customerNotStaying, companions: companionsOf(db, reservationId).length });
    if (guests < named) return invalid(`A lista já tem ${named} pessoas. Remova alguém antes de diminuir o número.`);
  }
  db.transaction((tx) => {
    tx.update(reservation).set({ carPlate, carModel, customerNotStaying: d.customerNotStaying, guests }).where(eq(reservation.id, reservationId)).run();
    raiseGuestCount(tx as unknown as Db, reservationId);
  });
  return { ok: true };
}

/** Acompanhantes da estadia anterior mais recente do mesmo Cliente que tenha algum (só em imóveis visíveis). */
export function previousCompanions(db: Db, actor: Actor, reservationId: number): Companion[] {
  const r = db.select().from(reservation).where(eq(reservation.id, reservationId)).get();
  if (!r || r.customerId === null) return [];
  const earlier = db
    .select()
    .from(reservation)
    .where(and(eq(reservation.customerId, r.customerId), eq(reservation.state, "confirmed"), ne(reservation.id, r.id), lt(reservation.checkIn, r.checkIn)))
    .orderBy(desc(reservation.checkIn), desc(reservation.id))
    .all();
  for (const e of earlier) {
    if (!visibleProperty(db, actor, e.propertyId)) continue;
    const list = companionsOf(db, e.id);
    if (list.length) return list;
  }
  return [];
}

/** "Repetir da última estadia": só preenche uma lista vazia, para nunca duplicar ninguém. */
export function repeatPreviousCompanions(db: Db, actor: Actor, reservationId: number): { ok: true } | Failure {
  const found = editableReservation(db, actor, reservationId);
  if (!found.ok) return found;
  if (companionsOf(db, reservationId).length) return invalid("Essa reserva já tem acompanhantes.");
  const previous = previousCompanions(db, actor, reservationId);
  if (!previous.length) return invalid("Não há acompanhantes em uma estadia anterior deste cliente.");
  db.transaction((tx) => {
    tx.insert(companion).values(previous.map(({ name, document, birthDate }) => ({ reservationId, name, document, birthDate }))).run();
    raiseGuestCount(tx as unknown as Db, reservationId);
  });
  return { ok: true };
}
