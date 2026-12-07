import { and, asc, desc, eq, gte, isNull, lte, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { category, channel, customer, ledgerEntry, property, reservation } from "@/db/schema";
import { can, type Action } from "@/lib/access/policies";
import { invalid, listProperties, noPermission, notFound, visibleProperty, type Actor, type Failure } from "@/lib/calendar/service";
import { dateInMonth, daysInMonth, formatDateBr, type DateString, type Month } from "@/lib/domain/dates";
import {
  channelReport,
  expensesByCategory,
  groupTotals,
  monthlyReport,
  reservationBalance,
  totals,
  validateEntry,
  validatePayout,
  type Direction,
  type PayoutData,
  type ReservationBalance,
  type SystemCategory,
  type Totals,
} from "@/lib/domain/finance";
import { stripAccents } from "@/lib/domain/search";

// Leitura e escrita do Financeiro. Só o Dono passa (política "finance"), com uma exceção:
// o saldo a receber de uma Reserva, que também é de quem vê valores (getReservationBalance).

const allowed = (actor: Actor, action: Action) => can(actor.role, "finance", action);

// ---------- categorias ----------

const MAX_CATEGORY_NAME_LENGTH = 60;

export type Category = { id: number; name: string; direction: Direction; system: SystemCategory | null; inUse: boolean };

function readCategories(db: Db) {
  return db
    .select()
    .from(category)
    .all()
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

export function listCategories(db: Db, actor: Actor): { ok: true; categories: Category[] } | Failure {
  if (!allowed(actor, "read")) return noPermission;
  const used = new Set(db.selectDistinct({ id: ledgerEntry.categoryId }).from(ledgerEntry).all().map((e) => e.id));
  return { ok: true, categories: readCategories(db).map((x) => ({ ...x, inUse: used.has(x.id) })) };
}

function categoryNameError(db: Db, name: string, direction: Direction, ignoreId?: number): string | null {
  if (!name) return "Informe o nome da categoria.";
  if (name.length > MAX_CATEGORY_NAME_LENGTH) return `O nome pode ter no máximo ${MAX_CATEGORY_NAME_LENGTH} caracteres.`;
  const taken = readCategories(db).some((x) => x.id !== ignoreId && x.direction === direction && stripAccents(x.name) === stripAccents(name));
  return taken ? "Já existe uma categoria com esse nome." : null;
}

export function createCategory(db: Db, actor: Actor, d: { name: string; direction: string }): { ok: true; id: number } | Failure {
  if (!allowed(actor, "write")) return noPermission;
  if (d.direction !== "in" && d.direction !== "out") return invalid("Diga se a categoria é de entrada ou de saída.");
  const name = d.name.trim();
  const error = categoryNameError(db, name, d.direction);
  if (error) return invalid(error);
  return { ok: true, id: db.insert(category).values({ name, direction: d.direction }).returning().get().id };
}

export function renameCategory(db: Db, actor: Actor, id: number, name: string): { ok: true } | Failure {
  if (!allowed(actor, "write")) return noPermission;
  const current = db.select().from(category).where(eq(category.id, id)).get();
  if (!current) return notFound("Categoria");
  const clean = name.trim();
  const error = categoryNameError(db, clean, current.direction, id);
  if (error) return invalid(error);
  db.update(category).set({ name: clean }).where(eq(category.id, id)).run();
  return { ok: true };
}

export function removeCategory(db: Db, actor: Actor, id: number): { ok: true } | Failure {
  if (!allowed(actor, "write")) return noPermission;
  const current = db.select().from(category).where(eq(category.id, id)).get();
  if (!current) return notFound("Categoria");
  if (current.system) return invalid("Essa categoria é usada nas contas: dá para renomear, não para remover.");
  const used = db.select({ id: ledgerEntry.id }).from(ledgerEntry).where(eq(ledgerEntry.categoryId, id)).limit(1).get();
  if (used) return invalid("Essa categoria tem lançamentos e não pode ser removida.");
  db.delete(category).where(eq(category.id, id)).run();
  return { ok: true };
}

// ---------- lançamentos ----------

export type EntryData = {
  date: DateString;
  amountCents: number;
  categoryId: number;
  /** null: geral. Ignorado quando há reserva (vale o imóvel dela). */
  propertyId: number | null;
  reservationId: number | null;
  note: string;
};

export type Entry = {
  id: number;
  date: DateString;
  amountCents: number;
  direction: Direction;
  system: SystemCategory | null;
  note: string;
  category: { id: number; name: string };
  property: { id: number; name: string } | null;
  reservation: { id: number; checkIn: DateString; checkOut: DateString; channel: string; customer: string | null } | null;
};

/** Ponto único de leitura dos Lançamentos, do mais recente para o mais antigo. Quem chama já conferiu a permissão. */
function readEntries(db: Db, ...filters: (SQL | undefined)[]): Entry[] {
  return db
    .select({ e: ledgerEntry, category, property: property.name, r: reservation, channel: channel.name, customer: customer.name })
    .from(ledgerEntry)
    .innerJoin(category, eq(category.id, ledgerEntry.categoryId))
    .leftJoin(property, eq(property.id, ledgerEntry.propertyId))
    .leftJoin(reservation, eq(reservation.id, ledgerEntry.reservationId))
    .leftJoin(channel, eq(channel.id, reservation.channelId))
    .leftJoin(customer, eq(customer.id, reservation.customerId))
    .where(and(...filters))
    .orderBy(desc(ledgerEntry.date), desc(ledgerEntry.id))
    .all()
    .map((row) => ({
      id: row.e.id,
      date: row.e.date,
      amountCents: row.e.amountCents,
      direction: row.category.direction,
      system: row.category.system,
      note: row.e.note,
      category: { id: row.category.id, name: row.category.name },
      property: row.e.propertyId === null ? null : { id: row.e.propertyId, name: row.property! },
      reservation: row.r ? { id: row.r.id, checkIn: row.r.checkIn, checkOut: row.r.checkOut, channel: row.channel!, customer: row.customer } : null,
    }));
}

function between(start: DateString, end: DateString) {
  return and(gte(ledgerEntry.date, start), lte(ledgerEntry.date, end));
}

/** `propertyId` null traz só os gerais; ausente traz todos. */
export function listEntries(
  db: Db,
  actor: Actor,
  options: { month?: Month; propertyId?: number | null },
): { ok: true; entries: Entry[]; totals: Totals } | Failure {
  if (!allowed(actor, "read")) return noPermission;
  const { month, propertyId } = options;
  const entries = readEntries(
    db,
    month ? between(dateInMonth(month, 1), dateInMonth(month, daysInMonth(month.year, month.month))) : undefined,
    propertyId === undefined ? undefined : propertyId === null ? isNull(ledgerEntry.propertyId) : eq(ledgerEntry.propertyId, propertyId),
  );
  return { ok: true, entries, totals: totals(entries) };
}

/** Confere os dados e resolve o imóvel; devolve os valores prontos para gravar. */
function prepareEntry(db: Db, d: EntryData): { values: Omit<typeof ledgerEntry.$inferInsert, "createdAt"> } | Failure {
  const cat = db.select().from(category).where(eq(category.id, d.categoryId)).get();
  if (!cat) return invalid("Escolha uma categoria.");
  const note = d.note.trim();
  const error = validateEntry({ date: d.date, amountCents: d.amountCents, system: cat.system, hasReservation: d.reservationId !== null, note });
  if (error) return invalid(error);
  let propertyId = d.propertyId;
  if (d.reservationId !== null) {
    const r = db.select().from(reservation).where(eq(reservation.id, d.reservationId)).get();
    if (!r) return notFound("Reserva");
    propertyId = r.propertyId;
  } else if (propertyId !== null && !db.select().from(property).where(eq(property.id, propertyId)).get()) {
    return notFound("Imóvel");
  }
  return { values: { date: d.date, amountCents: d.amountCents, categoryId: cat.id, propertyId, reservationId: d.reservationId, note } };
}

export function createEntry(db: Db, actor: Actor, d: EntryData, now = new Date()): { ok: true; id: number } | Failure {
  if (!allowed(actor, "write")) return noPermission;
  const prepared = prepareEntry(db, d);
  if (!("values" in prepared)) return prepared;
  return { ok: true, id: db.insert(ledgerEntry).values({ ...prepared.values, createdAt: now }).returning().get().id };
}

export function updateEntry(db: Db, actor: Actor, id: number, d: EntryData): { ok: true } | Failure {
  if (!allowed(actor, "write")) return noPermission;
  if (!db.select().from(ledgerEntry).where(eq(ledgerEntry.id, id)).get()) return notFound("Lançamento");
  const prepared = prepareEntry(db, d);
  if (!("values" in prepared)) return prepared;
  db.update(ledgerEntry).set(prepared.values).where(eq(ledgerEntry.id, id)).run();
  return { ok: true };
}

export function removeEntry(db: Db, actor: Actor, id: number): { ok: true } | Failure {
  if (!allowed(actor, "write")) return noPermission;
  const removed = db.delete(ledgerEntry).where(eq(ledgerEntry.id, id)).run();
  return removed.changes > 0 ? { ok: true } : notFound("Lançamento");
}

// ---------- reserva ----------

/** "Recebi o repasse": a entrada líquida e a saída da Taxa da plataforma, juntas ou nenhuma. */
export function registerPayout(
  db: Db,
  actor: Actor,
  reservationId: number,
  d: PayoutData & { note?: string },
  now = new Date(),
): { ok: true } | Failure {
  if (!allowed(actor, "write")) return noPermission;
  const error = validatePayout(d);
  if (error) return invalid(error);
  const systems = new Map(readCategories(db).map((x) => [x.system, x.id]));
  const line = (system: SystemCategory, amountCents: number) =>
    prepareEntry(db, { date: d.date, amountCents, categoryId: systems.get(system)!, propertyId: null, reservationId, note: d.note ?? "" });
  const lines = [line("rent", d.receivedCents), ...(d.feeCents > 0 ? [line("platform_fee", d.feeCents)] : [])];
  const values = [];
  for (const l of lines) {
    if (!("values" in l)) return l;
    values.push({ ...l.values, createdAt: now });
  }
  db.insert(ledgerEntry).values(values).run();
  return { ok: true };
}

function balanceOf(db: Db, reservationId: number): { balance: ReservationBalance; entries: Entry[]; propertyId: number } | null {
  const r = db.select().from(reservation).where(eq(reservation.id, reservationId)).get();
  if (!r) return null;
  const entries = readEntries(db, eq(ledgerEntry.reservationId, reservationId));
  const amounts = { grossAmountCents: r.grossAmountCents, cancelled: r.state === "cancelled", retainedAmountCents: r.retainedAmountCents };
  return { balance: reservationBalance(amounts, entries), entries, propertyId: r.propertyId };
}

export function getReservationFinance(
  db: Db,
  actor: Actor,
  reservationId: number,
): { ok: true; finance: ReservationBalance & { entries: Entry[] } } | Failure {
  if (!allowed(actor, "read")) return noPermission;
  const found = balanceOf(db, reservationId);
  return found ? { ok: true, finance: { ...found.balance, entries: found.entries } } : notFound("Reserva");
}

/** Só o número: quanto falta receber. É de quem vê os valores da Reserva, não do Financeiro. */
export function getReservationBalance(db: Db, actor: Actor, reservationId: number): { ok: true; balanceCents: number } | Failure {
  if (!can(actor.role, "reservation_amounts", "read")) return noPermission;
  const found = balanceOf(db, reservationId);
  if (!found || !visibleProperty(db, actor, found.propertyId)) return notFound("Reserva");
  return { ok: true, balanceCents: found.balance.balanceCents };
}

/** Reservas para o campo "reserva" de um Lançamento, da entrada mais recente para a mais antiga. */
export function reservationOptions(db: Db, actor: Actor): { ok: true; options: { id: number; label: string }[] } | Failure {
  if (!allowed(actor, "read")) return noPermission;
  const rows = db
    .select({ r: reservation, property: property.name, channel: channel.name, customer: customer.name })
    .from(reservation)
    .innerJoin(property, eq(property.id, reservation.propertyId))
    .innerJoin(channel, eq(channel.id, reservation.channelId))
    .leftJoin(customer, eq(customer.id, reservation.customerId))
    .orderBy(desc(reservation.checkIn), asc(reservation.id))
    .all();
  const options = rows.map(({ r, property: propertyName, channel: channelName, customer: customerName }) => ({
    id: r.id,
    label: [`${formatDateBr(r.checkIn)} → ${formatDateBr(r.checkOut)}`, propertyName, channelName, customerName, r.state === "cancelled" ? "cancelada" : null]
      .filter(Boolean)
      .join(" · "),
  }));
  return { ok: true, options };
}

// ---------- relatório ----------

export type Report = {
  ok: true;
  /** O período escolhido: o mês, ou o ano inteiro. */
  totals: Totals;
  /** Sempre os doze meses do ano escolhido. */
  months: ({ month: number } & Totals)[];
  /** `id` null é o "Geral": o que não tem imóvel, sem rateio. */
  properties: ({ id: number | null; name: string } & Totals)[];
  channels: ReturnType<typeof channelReport>;
  expenses: ReturnType<typeof expensesByCategory>;
  /** Anos com algum Lançamento, do mais recente para o mais antigo. */
  years: number[];
};

export function getReport(db: Db, actor: Actor, period: { year: number; month?: number }): Report | Failure {
  if (!allowed(actor, "read")) return noPermission;
  const { year, month } = period;
  const ofYear = readEntries(db, between(`${year}-01-01`, `${year}-12-31`));
  const prefix = month === undefined ? "" : `${year}-${String(month).padStart(2, "0")}-`;
  const lines = ofYear.filter((e) => e.date.startsWith(prefix));

  const byProperty = groupTotals(lines, (e) => e.property?.id ?? null);
  const properties: Report["properties"] = listProperties(db, actor, { includeInactive: true })
    .filter((p) => byProperty.has(p.id))
    .map((p) => ({ id: p.id, name: p.name, ...byProperty.get(p.id)! }));
  const general = byProperty.get(null);
  if (general) properties.push({ id: null, name: "Geral", ...general });

  const years = new Set(db.selectDistinct({ date: ledgerEntry.date }).from(ledgerEntry).all().map((e) => Number(e.date.slice(0, 4))));
  return {
    ok: true,
    totals: totals(lines),
    months: monthlyReport(ofYear, year),
    properties,
    channels: channelReport(lines.map((e) => ({ ...e, channel: e.reservation?.channel ?? null }))),
    expenses: expensesByCategory(lines.map((e) => ({ ...e, category: e.category.name }))),
    years: [...years].sort((a, b) => b - a),
  };
}
