import { and, asc, eq, gt, gte, lt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { priceAdjustment, block, channel, customer, installment, note, property, propertyDisabledChannel, propertyListing, reservation, user, userProperty } from "@/db/schema";
import { can, type Role } from "@/lib/access/policies";
import { maskPhone } from "@/lib/domain/masks";
import { buildDays, type CalendarDay } from "@/lib/domain/calendar";
import { MAX_EXTERNAL_ID, normalizeReservationCode, parseListingId } from "@/lib/domain/external-ids";
import { findConflict, validateRange, type Occupancy } from "@/lib/domain/conflicts";
import { dateInMonth, daysInMonth, isDate, listNights, nightsBetween, addDays, todayIn, type DateString, type Month } from "@/lib/domain/dates";
import { addMonths, installmentsTotal, MAX_INSTALLMENTS, monthlyInstallments, validateInstallments, type Installment } from "@/lib/domain/installments";
import { validateCancellation, type CancellationData, type Canceller } from "@/lib/domain/cancellation";
import { formatCurrency, MAX_NIGHT_PRICE_CENTS } from "@/lib/domain/money";
import { minimumStayAtCheckIn, nightPrice, suggestedAmount, type Adjustment } from "@/lib/domain/prices";
import { summarizePrices } from "@/lib/domain/reservation-summary";
import { rulesInEffect } from "@/lib/pricing/rules";

export type Actor = { id: number; role: Role };

/** O dia de hoje no fuso do app: o dia em que a reserva é lançada, que decide qual versão das Regras de preço vale. */
export const todayOf = (now: Date): DateString => todayIn(process.env.TZ ?? "America/Sao_Paulo", now);

export type Failure = {
  ok: false;
  reason: "no_permission" | "invalid" | "conflict" | "not_found";
  message: string;
};

export const noPermission: Failure = { ok: false, reason: "no_permission", message: "Você não tem permissão para isso." };
export const notFound = (o: string): Failure => ({ ok: false, reason: "not_found", message: `${o} não encontrado.` });
export const invalid = (message: string): Failure => ({ ok: false, reason: "invalid", message });

const NO_CHANNEL = "Marque pelo menos um canal para o imóvel.";
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

// ---------- estado ----------

export function reservationState(r: { cancelled: boolean; checkOut: DateString }, today: DateString): "confirmed" | "completed" | "cancelled" {
  if (r.cancelled) return "cancelled";
  return r.checkOut <= today ? "completed" : "confirmed";
}

// ---------- imóveis ----------

export type VisibleProperty = {
  id: number;
  name: string;
  defaultCheckinTime: string;
  defaultCheckoutTime: string;
  active: boolean;
  /** Só vem para quem pode ver preços. */
  basePriceCents?: number;
};

type PropertyRow = typeof property.$inferSelect;

function toVisible(i: PropertyRow, actor: Actor): VisibleProperty {
  const v: VisibleProperty = { id: i.id, name: i.name, defaultCheckinTime: i.defaultCheckinTime, defaultCheckoutTime: i.defaultCheckoutTime, active: i.active };
  if (can(actor.role, "prices", "read")) v.basePriceCents = i.basePriceCents;
  return v;
}

export function staffProperties(db: Db, userId: number): number[] {
  return db.select({ id: userProperty.propertyId }).from(userProperty).where(eq(userProperty.userId, userId)).all().map((l) => l.id);
}

/** Ponto único de visibilidade: Equipe só enxerga os imóveis liberados para ela. */
function allowedProperties(db: Db, actor: Actor, includeInactive = false): PropertyRow[] {
  const all = db.select().from(property).orderBy(asc(property.name)).all().filter((i) => includeInactive || i.active);
  if (!can(actor.role, "property", "read")) return [];
  if (actor.role !== "staff") return all;
  const granted = new Set(staffProperties(db, actor.id));
  return all.filter((i) => granted.has(i.id));
}

export function visibleProperty(db: Db, actor: Actor, id: number): PropertyRow | null {
  return allowedProperties(db, actor).find((i) => i.id === id) ?? null;
}

export function listProperties(db: Db, actor: Actor, options: { includeInactive?: boolean } = {}): VisibleProperty[] {
  return allowedProperties(db, actor, options.includeInactive).map((i) => toVisible(i, actor));
}

type PropertyData = { name: string; checkinTime: string; checkoutTime: string; basePriceCents: number };

function validateProperty(d: PropertyData): string | null {
  if (!d.name.trim()) return "Informe o nome do imóvel.";
  if (d.name.trim().length > 120) return "O nome pode ter no máximo 120 caracteres.";
  if (!TIME_PATTERN.test(d.checkinTime) || !TIME_PATTERN.test(d.checkoutTime)) return "Informe horários válidos (HH:MM).";
  if (!Number.isInteger(d.basePriceCents) || d.basePriceCents <= 0) return "Informe um preço-base maior que zero.";
  return null;
}

/** ID do anúncio por canal. Texto vazio apaga; canal que não vem na lista fica como está. */
export type ListingInput = { channelId: number; listingId: string };

function cleanListings(db: Db, input: ListingInput[], propertyId?: number): { listings: ListingInput[] } | { error: string } {
  const names = new Map(listChannels(db).map((x) => [x.id, x.name]));
  const taken = db.select({ l: propertyListing, name: property.name }).from(propertyListing).innerJoin(property, eq(property.id, propertyListing.propertyId)).all();
  const listings: ListingInput[] = [];
  for (const { channelId, listingId } of input) {
    const channelName = names.get(channelId);
    if (!channelName) return { error: "Canal desconhecido." };
    const id = parseListingId(listingId);
    if (id === null) return { error: `Não achei o ID no endereço do ${channelName}. Cole o ID do anúncio.` };
    if (id.length > MAX_EXTERNAL_ID) return { error: `O ID do anúncio pode ter no máximo ${MAX_EXTERNAL_ID} caracteres.` };
    const other = id && taken.find((t) => t.l.channelId === channelId && t.l.listingId === id && t.l.propertyId !== propertyId);
    if (other) return { error: `Esse ID do ${channelName} já está no imóvel ${other.name}.` };
    listings.push({ channelId, listingId: id });
  }
  return { listings };
}

function saveListings(db: Db, propertyId: number, listings: ListingInput[]): void {
  for (const { channelId, listingId } of listings) {
    db.delete(propertyListing).where(and(eq(propertyListing.propertyId, propertyId), eq(propertyListing.channelId, channelId))).run();
    if (listingId) db.insert(propertyListing).values({ propertyId, channelId, listingId }).run();
  }
}

/** De cada imóvel que o ator vê, os IDs de anúncio por canal. */
export function listingsByProperty(db: Db, actor: Actor): Record<number, Record<number, string>> {
  const visible = new Set(allowedProperties(db, actor, true).map((p) => p.id));
  const byProperty: Record<number, Record<number, string>> = {};
  for (const l of db.select().from(propertyListing).all()) {
    if (visible.has(l.propertyId)) (byProperty[l.propertyId] ??= {})[l.channelId] = l.listingId;
  }
  return byProperty;
}

export function createProperty(db: Db, actor: Actor, d: PropertyData & { channelIds?: number[]; listings?: ListingInput[] }, now = new Date()): { ok: true; id: number } | Failure {
  if (!can(actor.role, "property", "write")) return noPermission;
  const error = validateProperty(d);
  if (error) return invalid(error);
  if (noChannel(db, d.channelIds)) return invalid(NO_CHANNEL);
  const cleaned = cleanListings(db, d.listings ?? []);
  if ("error" in cleaned) return invalid(cleaned.error);
  const i = db
    .insert(property)
    .values({ name: d.name.trim(), defaultCheckinTime: d.checkinTime, defaultCheckoutTime: d.checkoutTime, basePriceCents: d.basePriceCents, createdAt: now })
    .returning()
    .get();
  if (d.channelIds) saveChannels(db, i.id, d.channelIds);
  saveListings(db, i.id, cleaned.listings);
  return { ok: true, id: i.id };
}

export function updateProperty(
  db: Db,
  actor: Actor,
  id: number,
  d: Partial<PropertyData> & { active?: boolean; channelIds?: number[]; listings?: ListingInput[] },
): { ok: true } | Failure {
  if (!can(actor.role, "property", "write")) return noPermission;
  const current = db.select().from(property).where(eq(property.id, id)).get();
  if (!current) return notFound("Imóvel");
  const together: PropertyData = {
    name: d.name ?? current.name,
    checkinTime: d.checkinTime ?? current.defaultCheckinTime,
    checkoutTime: d.checkoutTime ?? current.defaultCheckoutTime,
    basePriceCents: d.basePriceCents ?? current.basePriceCents,
  };
  const error = validateProperty(together);
  if (error) return invalid(error);
  if (noChannel(db, d.channelIds)) return invalid(NO_CHANNEL);
  const cleaned = cleanListings(db, d.listings ?? [], id);
  if ("error" in cleaned) return invalid(cleaned.error);
  if (d.channelIds) saveChannels(db, id, d.channelIds);
  saveListings(db, id, cleaned.listings);
  db.update(property)
    .set({ name: together.name.trim(), defaultCheckinTime: together.checkinTime, defaultCheckoutTime: together.checkoutTime, basePriceCents: together.basePriceCents, active: d.active ?? current.active })
    .where(eq(property.id, id))
    .run();
  return { ok: true };
}

export function setStaffProperties(db: Db, actor: Actor, userId: number, propertyIds: number[]): { ok: true } | Failure {
  if (!can(actor.role, "users", "write")) return noPermission;
  const target = db.select().from(user).where(eq(user.id, userId)).get();
  if (!target || target.role !== "staff") return invalid("Só usuários com papel Equipe têm imóveis liberados.");
  const existing = new Set(db.select({ id: property.id }).from(property).all().map((i) => i.id));
  const ids = [...new Set(propertyIds)].filter((id) => existing.has(id));
  db.transaction((tx) => {
    tx.delete(userProperty).where(eq(userProperty.userId, userId)).run();
    if (ids.length > 0) tx.insert(userProperty).values(ids.map((propertyId) => ({ userId, propertyId }))).run();
  });
  return { ok: true };
}

export function listChannels(db: Db): { id: number; name: string; icon: string; active: boolean }[] {
  return db.select().from(channel).orderBy(asc(channel.id)).all();
}

export type ReservationChannel = { id: number; name: string; icon: string; /** Imóveis que não usam o canal. */ offIn: number[] };

/** Os canais que o formulário de reserva oferece. */
export function reservationChannels(db: Db): ReservationChannel[] {
  const off = db.select().from(propertyDisabledChannel).all();
  return listChannels(db)
    .filter((x) => x.active)
    .map(({ id, name, icon }) => ({ id, name, icon, offIn: off.filter((o) => o.channelId === id).map((o) => o.propertyId) }));
}

/** Nome do canal → chave do ícone, para as telas que só têm o nome. */
export function channelIconsByName(db: Db): Record<string, string> {
  return Object.fromEntries(listChannels(db).map((x) => [x.name, x.icon]));
}

/** De cada imóvel, os canais que recebem reserva nele: os ativos no sistema menos os desligados no imóvel. */
export function channelsByProperty(db: Db, propertyIds: number[]): Record<number, number[]> {
  const active = listChannels(db).filter((x) => x.active);
  const off = new Set(db.select().from(propertyDisabledChannel).all().map((x) => `${x.propertyId}:${x.channelId}`));
  return Object.fromEntries(propertyIds.map((p) => [p, active.filter((x) => !off.has(`${p}:${x.id}`)).map((x) => x.id)]));
}

/** Grava quais canais ativos o imóvel usa. O que foi desligado de um canal hoje inativo fica como está. */
function saveChannels(db: Db, propertyId: number, channelIds: number[]): void {
  const used = new Set(channelIds);
  for (const x of listChannels(db).filter((x) => x.active)) {
    db.delete(propertyDisabledChannel).where(and(eq(propertyDisabledChannel.propertyId, propertyId), eq(propertyDisabledChannel.channelId, x.id))).run();
    if (!used.has(x.id)) db.insert(propertyDisabledChannel).values({ propertyId, channelId: x.id }).run();
  }
}

const noChannel = (db: Db, channelIds: number[] | undefined) => channelIds !== undefined && !listChannels(db).some((x) => x.active && channelIds.includes(x.id));

// ---------- ocupação (conflitos) ----------

function touchingOccupancies(db: Db, propertyId: number, checkIn: DateString, checkOut: DateString): Occupancy[] {
  const reservations = db
    .select()
    .from(reservation)
    .where(and(eq(reservation.propertyId, propertyId), lt(reservation.checkIn, checkOut), gt(reservation.checkOut, checkIn)))
    .all()
    .map((r): Occupancy => ({ id: r.id, type: "reservation", checkIn: r.checkIn, checkOut: r.checkOut, cancelled: r.state === "cancelled" }));
  const blocks = db
    .select()
    .from(block)
    .where(and(eq(block.propertyId, propertyId), lt(block.start, checkOut), gt(block.end, checkIn)))
    .all()
    .map((b): Occupancy => ({ id: b.id, type: "block", checkIn: b.start, checkOut: b.end }));
  return [...reservations, ...blocks];
}

function describeConflict(o: Occupancy): string {
  const br = (d: DateString) => d.split("-").reverse().join("/");
  return o.type === "reservation"
    ? `Já existe uma reserva de ${br(o.checkIn)} a ${br(o.checkOut)} nesse imóvel.`
    : `Esse período tem um bloqueio de ${br(o.checkIn)} a ${br(o.checkOut)}.`;
}

function propertyAdjustments(db: Db, propertyId: number): Adjustment[] {
  return db
    .select()
    .from(priceAdjustment)
    .where(eq(priceAdjustment.propertyId, propertyId))
    .all()
    .map((a) => ({ id: a.id, start: a.start, end: a.end, priceCents: a.priceCents, minimumStay: a.minimumStay }));
}

// ---------- reservas ----------

export type ReservationData = {
  propertyId: number;
  channelId: number;
  checkIn: DateString;
  checkOut: DateString;
  guests: number;
  /** null: usa o valor sugerido pelo calendário. */
  grossAmountCents: number | null;
  /** Quem paga mensal: gera as Parcelas, e o Valor bruto passa a ser a soma delas. */
  monthlyAmountCents?: number | null;
  /** Cliente já cadastrado (opcional). */
  customerId?: number | null;
  /** Cria o Cliente junto com a Reserva, na mesma transação (opcional; vale só se não houver clienteId). */
  newCustomer?: { name: string; phone?: string; email?: string };
  /** Código que o Canal deu à reserva (opcional). */
  externalCode?: string;
  /** Anotação inicial da reserva (opcional; precisa poder gravar anotações). */
  note?: string;
};

const MAX_NOTE_LENGTH = 2000;

/** Por que o código não serve, ou null. Uma cancelada não segura o código: a reserva pode ser lançada de novo. */
export function reservationCodeError(db: Db, channelId: number, code: string, reservationId?: number): string | null {
  if (!code) return null;
  if (code.length > MAX_EXTERNAL_ID) return `O código da reserva pode ter no máximo ${MAX_EXTERNAL_ID} caracteres.`;
  const other = db
    .select()
    .from(reservation)
    .where(and(eq(reservation.channelId, channelId), eq(reservation.externalCode, code), eq(reservation.state, "confirmed")))
    .all()
    .find((r) => r.id !== reservationId);
  return other ? `O código ${code} já está na reserva de ${other.checkIn.split("-").reverse().join("/")} desse canal.` : null;
}

export function createReservation(db: Db, actor: Actor, d: ReservationData, now = new Date()): { ok: true; id: number; warning?: string } | Failure {
  if (!can(actor.role, "reservation", "write")) return noPermission;
  const prop = visibleProperty(db, actor, d.propertyId);
  if (!prop) return db.select().from(property).where(eq(property.id, d.propertyId)).get() ? invalid("Esse imóvel está desativado.") : notFound("Imóvel");
  const rangeError = validateRange(d);
  if (rangeError) return invalid(rangeError);
  if (!Number.isInteger(d.guests) || d.guests < 1 || d.guests > 99) return invalid("Informe o número de hóspedes (1 a 99).");
  if (!db.select().from(channel).where(eq(channel.id, d.channelId)).get()) return invalid("Escolha um canal.");
  if (!channelsByProperty(db, [prop.id])[prop.id].includes(d.channelId)) return invalid("Esse imóvel não usa esse canal.");
  if (d.grossAmountCents !== null && (!Number.isInteger(d.grossAmountCents) || d.grossAmountCents < 0)) return invalid("Informe um valor válido.");

  const monthly = d.monthlyAmountCents ?? 0;
  const installments = monthly ? monthlyInstallments(d.checkIn, d.checkOut, monthly) : [];
  if (monthly) {
    if (!can(actor.role, "reservation_amounts", "write")) return noPermission;
    const error = installmentsError(d.checkIn, d.checkOut, installments);
    if (error) return invalid(error);
  }

  const externalCode = normalizeReservationCode(d.externalCode ?? "");
  const codeError = reservationCodeError(db, d.channelId, externalCode);
  if (codeError) return invalid(codeError);

  // Cliente: existente (precisa poder ler clientes) ou novo (precisa poder gravar clientes).
  const warnings: string[] = [];
  let customerId: number | null = null;
  let inlineCustomer: { name: string; phone: string; email: string } | null = null;
  if (d.customerId != null) {
    if (!can(actor.role, "customer", "read")) return noPermission;
    const c = db.select().from(customer).where(eq(customer.id, d.customerId)).get();
    if (!c) return notFound("Cliente");
    customerId = c.id;
    if (c.doNotAcceptAgain) warnings.push(`Atenção: ${c.name} está marcado como "não aceitar de novo".`);
  } else if (d.newCustomer && d.newCustomer.name.trim()) {
    if (!can(actor.role, "customer", "write")) return noPermission;
    const name = d.newCustomer.name.trim();
    const phone = maskPhone((d.newCustomer.phone ?? "").trim());
    const email = (d.newCustomer.email ?? "").trim();
    if (name.length > 120) return invalid("O nome do cliente pode ter no máximo 120 caracteres.");
    if (phone.length > 200) return invalid("O telefone pode ter no máximo 200 caracteres.");
    if (email.length > 200) return invalid("O e-mail pode ter no máximo 200 caracteres.");
    inlineCustomer = { name, phone, email };
  }

  const initialNote = (d.note ?? "").trim();
  if (initialNote) {
    if (!can(actor.role, "note", "write")) return noPermission;
    if (initialNote.length > MAX_NOTE_LENGTH) return invalid(`A anotação pode ter no máximo ${MAX_NOTE_LENGTH} caracteres.`);
  }

  const adjustments = propertyAdjustments(db, prop.id);
  const amount = monthly ? installmentsTotal(installments) : d.grossAmountCents ?? suggestedAmount(d.checkIn, d.checkOut, prop.basePriceCents, adjustments, rulesInEffect(db, prop.id, todayOf(now)));
  const minimum = minimumStayAtCheckIn(d.checkIn, adjustments);
  const nights = nightsBetween(d.checkIn, d.checkOut);
  if (minimum !== null && nights < minimum) warnings.push(`Atenção: nessa data a estadia mínima é de ${minimum} noites.`);

  // Conferir e gravar na mesma transação: o SQLite não tem restrição de exclusão por período.
  const r = db.transaction(
    (tx) => {
      const conflict = findConflict({ type: "reservation", ...d }, touchingOccupancies(tx as unknown as Db, prop.id, d.checkIn, d.checkOut));
      if (conflict) return { conflict };
      const resolvedCustomerId = inlineCustomer
        ? tx.insert(customer).values({ ...inlineCustomer, createdAt: now }).returning().get().id
        : customerId;
      const created = tx
        .insert(reservation)
        .values({ propertyId: prop.id, channelId: d.channelId, customerId: resolvedCustomerId, checkIn: d.checkIn, checkOut: d.checkOut, guests: d.guests, externalCode, grossAmountCents: amount, monthlyAmountCents: monthly, createdAt: now })
        .returning()
        .get();
      saveInstallments(tx as unknown as Db, created.id, installments);
      if (initialNote) tx.insert(note).values({ reservationId: created.id, text: initialNote, authorId: actor.id, createdAt: now }).run();
      return { id: created.id };
    },
    { behavior: "immediate" },
  );
  if ("conflict" in r && r.conflict) return { ok: false, reason: "conflict", message: describeConflict(r.conflict) };
  return { ok: true, id: r.id!, ...(warnings.length ? { warning: warnings.join(" ") } : {}) };
}

function installmentsError(checkIn: DateString, checkOut: DateString, list: Installment[]): string | null {
  if (addMonths(checkIn, MAX_INSTALLMENTS) < checkOut) return `O pagamento mensal vai até ${MAX_INSTALLMENTS} meses.`;
  return validateInstallments(list);
}

function saveInstallments(db: Db, reservationId: number, list: Installment[]): void {
  db.delete(installment).where(eq(installment.reservationId, reservationId)).run();
  for (const i of list) db.insert(installment).values({ reservationId, dueDate: i.dueDate, amountCents: i.amountCents }).run();
}

export type StayData = {
  checkOut: DateString;
  /** Vale só quando não há Parcelas; com elas, o Valor bruto é a soma. */
  grossAmountCents: number;
  installments: Installment[];
  /** O valor do mês, para a próxima vez que a estadia for estendida. */
  monthlyAmountCents: number;
};

/** Sair antes ou ficar mais: muda a saída, o valor e as Parcelas. Entrada, imóvel e canal não mudam. */
export function updateStay(db: Db, actor: Actor, id: number, d: StayData): { ok: true } | Failure {
  if (!can(actor.role, "reservation", "write") || !can(actor.role, "reservation_amounts", "write")) return noPermission;
  const r = db.select().from(reservation).where(eq(reservation.id, id)).get();
  if (!r || !visibleProperty(db, actor, r.propertyId)) return notFound("Reserva");
  if (r.state === "cancelled") return invalid("Essa reserva está cancelada.");
  const range = { checkIn: r.checkIn, checkOut: d.checkOut };
  const rangeError = validateRange(range);
  if (rangeError) return invalid(rangeError);
  const monthly = d.installments.length > 0;
  const error = monthly ? installmentsError(r.checkIn, d.checkOut, d.installments) : null;
  if (error) return invalid(error);
  const gross = monthly ? installmentsTotal(d.installments) : d.grossAmountCents;
  if (!Number.isInteger(gross) || gross < 0) return invalid("Informe um valor válido.");
  const monthlyCents = monthly ? d.monthlyAmountCents || d.installments[d.installments.length - 1].amountCents : 0;
  if (!Number.isInteger(monthlyCents) || monthlyCents < 0) return invalid("Informe um valor do mês válido.");

  const conflict = db.transaction(
    (tx) => {
      const t = tx as unknown as Db;
      // Relida aqui dentro: uma desistência pode ter sido registrada depois da leitura de cima.
      if (t.select().from(reservation).where(eq(reservation.id, id)).get()?.state === "cancelled") return "cancelled" as const;
      const found = findConflict({ type: "reservation", ...range }, touchingOccupancies(t, r.propertyId, r.checkIn, d.checkOut), { type: "reservation", id });
      if (found) return found;
      tx.update(reservation).set({ checkOut: d.checkOut, grossAmountCents: gross, monthlyAmountCents: monthlyCents }).where(eq(reservation.id, id)).run();
      saveInstallments(t, id, d.installments);
      return null;
    },
    { behavior: "immediate" },
  );
  if (conflict === "cancelled") return invalid("Essa reserva está cancelada.");
  return conflict ? { ok: false, reason: "conflict", message: describeConflict(conflict) } : { ok: true };
}

export type ReservationPreview = {
  nights: number;
  free: boolean;
  /** Por que não está livre. */
  conflict?: string;
  /** Só para quem vê preços. */
  suggestion?: { totalCents: number; perNightCents: number | null };
  /** Estadia mínima do ajuste que vale na entrada, se a estadia for mais curta (só para quem vê preços). */
  minimumStay?: number;
};

/** O que o formulário de Nova reserva mostra antes de salvar: noites, valor sugerido e se as datas estão livres. */
export function previewReservation(
  db: Db,
  actor: Actor,
  d: { propertyId: number; checkIn: DateString; checkOut: DateString },
  now = new Date(),
): { ok: true; preview: ReservationPreview } | Failure {
  if (!can(actor.role, "reservation", "write")) return noPermission;
  const prop = visibleProperty(db, actor, d.propertyId);
  if (!prop) return notFound("Imóvel");
  const rangeError = validateRange(d);
  if (rangeError) return invalid(rangeError);
  const conflict = findConflict({ type: "reservation", ...d }, touchingOccupancies(db, prop.id, d.checkIn, d.checkOut));
  const nights = nightsBetween(d.checkIn, d.checkOut);
  const preview: ReservationPreview = { nights, free: !conflict };
  if (conflict) preview.conflict = describeConflict(conflict);
  if (can(actor.role, "prices", "read")) {
    const adjustments = propertyAdjustments(db, prop.id);
    const rules = rulesInEffect(db, prop.id, todayOf(now));
    preview.suggestion = summarizePrices(listNights(d.checkIn, d.checkOut).map((n) => nightPrice(n, prop.basePriceCents, adjustments, rules)));
    const minimum = minimumStayAtCheckIn(d.checkIn, adjustments);
    if (minimum !== null && nights < minimum) preview.minimumStay = minimum;
  }
  return { ok: true, preview };
}

/** Desistência: grava quem desistiu, quando e o valor retido. A Reserva fica no histórico e libera as datas. */
export function registerCancellation(
  db: Db,
  actor: Actor,
  id: number,
  d: CancellationData,
  now = new Date(),
): { ok: true } | Failure {
  if (!can(actor.role, "reservation", "write") || !can(actor.role, "cancellation", "write")) return noPermission;
  const r = db.select().from(reservation).where(eq(reservation.id, id)).get();
  if (!r || !visibleProperty(db, actor, r.propertyId)) return notFound("Reserva");
  if (r.state === "cancelled") return invalid("Essa reserva já está cancelada.");
  const error = validateCancellation(d, r.grossAmountCents);
  if (error) return invalid(error);
  db.update(reservation)
    .set({
      state: "cancelled",
      cancelledAt: now,
      cancelledBy: d.cancelledBy as Canceller,
      cancellationDate: d.date,
      retainedAmountCents: d.retainedAmountCents,
    })
    .where(eq(reservation.id, id))
    .run();
  return { ok: true };
}

// ---------- bloqueios e ajustes ----------

type PeriodData = { propertyId: number; firstNight: DateString; lastNight: DateString };

/** Na tela o período é "primeira e última noite"; no banco vira [início, fim) como a Reserva. */
function periodRange(d: PeriodData): { start: DateString; end: DateString } | string {
  if (!isDate(d.firstNight) || !isDate(d.lastNight)) return "Informe datas válidas.";
  if (d.lastNight < d.firstNight) return "A última noite não pode ser antes da primeira.";
  return { start: d.firstNight, end: addDays(d.lastNight, 1) };
}

export function createBlock(db: Db, actor: Actor, d: PeriodData & { reason: string }, now = new Date()): { ok: true; id: number } | Failure {
  if (!can(actor.role, "calendar", "write")) return noPermission;
  const prop = visibleProperty(db, actor, d.propertyId);
  if (!prop) return notFound("Imóvel");
  const range = periodRange(d);
  if (typeof range === "string") return invalid(range);
  const r = db.transaction(
    (tx) => {
      const conflict = findConflict({ type: "block", checkIn: range.start, checkOut: range.end }, touchingOccupancies(tx as unknown as Db, prop.id, range.start, range.end));
      if (conflict) return { conflict };
      const b = tx.insert(block).values({ propertyId: prop.id, start: range.start, end: range.end, reason: d.reason.trim().slice(0, 200), createdAt: now }).returning().get();
      return { id: b.id };
    },
    { behavior: "immediate" },
  );
  if ("conflict" in r && r.conflict) return { ok: false, reason: "conflict", message: describeConflict(r.conflict) };
  return { ok: true, id: r.id! };
}

export function removeBlock(db: Db, actor: Actor, id: number): { ok: true } | Failure {
  if (!can(actor.role, "calendar", "write")) return noPermission;
  const b = db.select().from(block).where(eq(block.id, id)).get();
  if (!b || !visibleProperty(db, actor, b.propertyId)) return notFound("Bloqueio");
  db.delete(block).where(eq(block.id, id)).run();
  return { ok: true };
}

export function createAdjustment(
  db: Db,
  actor: Actor,
  d: PeriodData & { priceCents: number; minimumStay: number | null },
  now = new Date(),
): { ok: true; id: number } | Failure {
  if (!can(actor.role, "prices", "write")) return noPermission;
  const prop = visibleProperty(db, actor, d.propertyId);
  if (!prop) return notFound("Imóvel");
  const range = periodRange(d);
  if (typeof range === "string") return invalid(range);
  if (!Number.isInteger(d.priceCents) || d.priceCents <= 0) return invalid("Informe um preço maior que zero.");
  if (d.priceCents > MAX_NIGHT_PRICE_CENTS) return invalid(`O preço da noite não pode passar de ${formatCurrency(MAX_NIGHT_PRICE_CENTS)}.`);
  if (d.minimumStay !== null && (!Number.isInteger(d.minimumStay) || d.minimumStay < 1 || d.minimumStay > 365)) return invalid("A estadia mínima precisa ser de 1 noite ou mais.");
  const a = db
    .insert(priceAdjustment)
    .values({ propertyId: prop.id, start: range.start, end: range.end, priceCents: d.priceCents, minimumStay: d.minimumStay, createdAt: now })
    .returning()
    .get();
  return { ok: true, id: a.id };
}

export function removeAdjustment(db: Db, actor: Actor, id: number): { ok: true } | Failure {
  if (!can(actor.role, "prices", "write")) return noPermission;
  const a = db.select().from(priceAdjustment).where(eq(priceAdjustment.id, id)).get();
  if (!a || !visibleProperty(db, actor, a.propertyId)) return notFound("Ajuste");
  db.delete(priceAdjustment).where(eq(priceAdjustment.id, id)).run();
  return { ok: true };
}

// ---------- leitura do calendário ----------

export type MonthReservation = {
  id: number;
  checkIn: DateString;
  checkOut: DateString;
  guests: number;
  channel: string;
  cancelled: boolean;
  /** Só vem para quem pode ver o nome do cliente (Equipe vê só o nome). */
  customer?: { id: number; name: string };
  /** Só vem para quem pode ver desistências; o valor retido, só para quem também vê valores. */
  cancellation?: { cancelledBy: Canceller | null; date: DateString | null; retainedAmountCents?: number };
  /** Só vem para quem pode ver valores. */
  grossAmountCents?: number;
};

export type MonthBlock = { id: number; checkIn: DateString; checkOut: DateString; reason: string };

function monthBounds(month: Month): { start: DateString; end: DateString } {
  return { start: dateInMonth(month, 1), end: addDays(dateInMonth(month, daysInMonth(month.year, month.month)), 1) };
}

function readMonth(db: Db, actor: Actor, prop: PropertyRow, month: Month, asOf: DateString) {
  const { start, end } = monthBounds(month);
  return readPeriod(db, actor, prop, start, end, asOf);
}

/** Tudo de um imóvel em [start, end): dias, reservas, bloqueios e ajustes. Ponto único de leitura do calendário. */
function readPeriod(db: Db, actor: Actor, prop: PropertyRow, start: DateString, end: DateString, asOf: DateString, departuresOnStart = false) {
  const withAmount = can(actor.role, "reservation_amounts", "read");
  const withCustomer = can(actor.role, "customer_name", "read");
  const withCancellation = can(actor.role, "cancellation", "read");
  const reservations: MonthReservation[] = db
    .select({ r: reservation, channel: channel.name, customerId: customer.id, customerName: customer.name })
    .from(reservation)
    .innerJoin(channel, eq(channel.id, reservation.channelId))
    .leftJoin(customer, eq(customer.id, reservation.customerId))
    .where(and(eq(reservation.propertyId, prop.id), lt(reservation.checkIn, end), (departuresOnStart ? gte : gt)(reservation.checkOut, start)))
    .orderBy(asc(reservation.checkIn))
    .all()
    .map(({ r, channel: channelName, customerId, customerName }) => {
      const base: MonthReservation = { id: r.id, checkIn: r.checkIn, checkOut: r.checkOut, guests: r.guests, channel: channelName, cancelled: r.state === "cancelled" };
      if (withAmount) base.grossAmountCents = r.grossAmountCents;
      if (withCustomer && customerId !== null && customerName !== null) base.customer = { id: customerId, name: customerName };
      if (withCancellation && base.cancelled) {
        base.cancellation = { cancelledBy: r.cancelledBy, date: r.cancellationDate };
        if (withAmount) base.cancellation.retainedAmountCents = r.retainedAmountCents;
      }
      return base;
    });
  const blocks: MonthBlock[] = db
    .select()
    .from(block)
    .where(and(eq(block.propertyId, prop.id), lt(block.start, end), gt(block.end, start)))
    .orderBy(asc(block.start))
    .all()
    .map((b) => ({ id: b.id, checkIn: b.start, checkOut: b.end, reason: b.reason }));
  const canSeePrices = can(actor.role, "prices", "read");
  const adjustments = canSeePrices ? propertyAdjustments(db, prop.id).filter((a) => a.start < end && a.end > start) : undefined;
  const days: CalendarDay[] = buildDays(
    listNights(start, end),
    {
      basePrice: prop.basePriceCents,
      adjustments: canSeePrices ? propertyAdjustments(db, prop.id) : [],
      // Os preços do calendário são os de uma reserva lançada hoje (`asOf`).
      rules: canSeePrices ? rulesInEffect(db, prop.id, asOf) : [],
      reservations: reservations.map((r) => ({ id: r.id, checkIn: r.checkIn, checkOut: r.checkOut, cancelled: r.cancelled })),
      blocks: blocks.map((b) => ({ id: b.id, checkIn: b.checkIn, checkOut: b.checkOut })),
    },
    canSeePrices,
  );
  return { property: toVisible(prop, actor), days, reservations, blocks, adjustments };
}

export function monthCalendar(db: Db, actor: Actor, propertyId: number, month: Month, now = new Date()) {
  const prop = visibleProperty(db, actor, propertyId);
  if (!prop) return notFound("Imóvel");
  return { ok: true as const, ...readMonth(db, actor, prop, month, todayOf(now)) };
}

export function monthReservations(db: Db, actor: Actor, propertyId: number, month: Month, now = new Date()) {
  const c = monthCalendar(db, actor, propertyId, month, now);
  return c.ok ? { ok: true as const, reservations: c.reservations } : c;
}

/** Vários imóveis lado a lado: só entram os que o usuário pode ver. */
export function timeline(db: Db, actor: Actor, propertyIds: number[], month: Month, now = new Date()) {
  const requested = new Set(propertyIds);
  const properties = allowedProperties(db, actor)
    .filter((i) => requested.has(i.id))
    .sort((a, b) => propertyIds.indexOf(a.id) - propertyIds.indexOf(b.id))
    .map((prop) => {
      const { property: v, days, reservations, blocks, adjustments } = readMonth(db, actor, prop, month, todayOf(now));
      return { property: v, days, reservations, blocks, adjustments };
    });
  return { ok: true as const, properties };
}


/** Um período qualquer (uma quinzena, por exemplo) de vários imóveis. Só entram os imóveis que o usuário pode ver. */
export function periodCalendar(
  db: Db,
  actor: Actor,
  propertyIds: number[],
  start: DateString,
  end: DateString,
  now = new Date(),
  /** Traz também as reservas que saem em `start`: o calendário desenha a manhã delas. */
  departuresOnStart = false,
) {
  const requested = new Set(propertyIds);
  const properties = allowedProperties(db, actor)
    .filter((i) => requested.has(i.id))
    .map((prop) => readPeriod(db, actor, prop, start, end, todayOf(now), departuresOnStart));
  return { ok: true as const, properties };
}

/** Ajustes de preço de um imóvel visível, para quem pode ver preços. */
export function listAdjustments(db: Db, actor: Actor, propertyId: number): { ok: true; adjustments: Adjustment[] } | Failure {
  if (!can(actor.role, "prices", "read")) return noPermission;
  if (!visibleProperty(db, actor, propertyId)) return notFound("Imóvel");
  return { ok: true, adjustments: propertyAdjustments(db, propertyId).sort((a, b) => a.start.localeCompare(b.start)) };
}
