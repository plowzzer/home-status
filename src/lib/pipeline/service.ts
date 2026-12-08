import { and, asc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { channel, customer, messageTemplate, pipelineCard, pipelineStage, pipelineTask, pipelineTaskDone, reservation } from "@/db/schema";
import { can } from "@/lib/access/policies";
import { visibleProperty, invalid, notFound, noPermission, type Failure, type Actor } from "@/lib/calendar/service";
import { addDays, type DateString } from "@/lib/domain/dates";
import { fillTemplate, reservationValues } from "@/lib/domain/messages";
import { companionsOf } from "@/lib/guests/service";

// Esteira: as Etapas de um Imóvel e onde está cada Reserva. Dono e Gestor usam; só o Dono edita as Etapas.

export type Stage = { id: number; name: string; templateId: number | null; tasks: { id: number; title: string }[] };

export type Card = {
  reservationId: number;
  stageId: number;
  customerName: string | null;
  checkIn: DateString;
  checkOut: DateString;
  guests: number;
  channel: { name: string; icon: string };
  doneTaskIds: number[];
  /** O Modelo de mensagem da Etapa, já preenchido com os dados desta Reserva. */
  message: { title: string; text: string } | null;
};

export type ClosedCard = { reservationId: number; customerName: string | null; checkIn: DateString; checkOut: DateString };

/** Reserva que já saiu há mais que isso e nunca foi movida não entra no quadro. */
const RECENT_DAYS = 30;
const CLOSED_DAYS = 90;
const MAX_NAME = 40;
const MAX_TASK = 120;
const MAX_TASKS = 20;
const MAX_STAGES = 12;

const SUGGESTED: { name: string; tasks: string[] }[] = [
  { name: "Reservou", tasks: ["Conferir os dados do cliente", "Enviar boas-vindas"] },
  { name: "Antes da chegada", tasks: ["Combinar o horário de chegada", "Enviar endereço e acessos"] },
  { name: "Hospedado", tasks: ["Confirmar que deu tudo certo na chegada"] },
  { name: "Saída", tasks: ["Agendar a limpeza", "Conferir o imóvel"] },
  { name: "Pedir feedback", tasks: ["Pedir a avaliação"] },
];

function stagesOf(db: Db, propertyId: number): Stage[] {
  const stages = db.select().from(pipelineStage).where(eq(pipelineStage.propertyId, propertyId)).orderBy(asc(pipelineStage.position), asc(pipelineStage.id)).all();
  if (stages.length === 0) return [];
  const tasks = db
    .select()
    .from(pipelineTask)
    .where(inArray(pipelineTask.stageId, stages.map((s) => s.id)))
    .orderBy(asc(pipelineTask.position), asc(pipelineTask.id))
    .all();
  return stages.map((s) => ({
    id: s.id,
    name: s.name,
    templateId: s.templateId,
    tasks: tasks.filter((t) => t.stageId === s.id).map((t) => ({ id: t.id, title: t.title })),
  }));
}

export function getBoard(db: Db, actor: Actor, propertyId: number, today: DateString): { ok: true; stages: Stage[]; cards: Card[]; closed: ClosedCard[] } | Failure {
  if (!can(actor.role, "pipeline", "read")) return noPermission;
  const property = visibleProperty(db, actor, propertyId);
  if (!property) return notFound("Imóvel");
  const stages = stagesOf(db, propertyId);
  if (stages.length === 0) return { ok: true, stages, cards: [], closed: [] };

  const rows = db
    .select({ r: reservation, card: pipelineCard, c: customer, customerName: customer.name, channelName: channel.name, channelIcon: channel.icon })
    .from(reservation)
    .innerJoin(channel, eq(channel.id, reservation.channelId))
    .leftJoin(customer, eq(customer.id, reservation.customerId))
    .leftJoin(pipelineCard, eq(pipelineCard.reservationId, reservation.id))
    .where(and(eq(reservation.propertyId, propertyId), eq(reservation.state, "confirmed")))
    .orderBy(asc(reservation.checkIn), asc(reservation.id))
    .all();
  const open = rows.filter(({ r, card }) => !card?.closedAt && (card !== null || r.checkOut >= addDays(today, -RECENT_DAYS)));
  const done = open.length
    ? db.select().from(pipelineTaskDone).where(inArray(pipelineTaskDone.reservationId, open.map(({ r }) => r.id))).all()
    : [];
  const templates = db.select().from(messageTemplate).where(eq(messageTemplate.propertyId, propertyId)).all();

  const cards = open.map(({ r, card, c, customerName, channelName, channelIcon }): Card => {
    const stage = stages.find((s) => s.id === card?.stageId) ?? stages[0];
    const template = templates.find((t) => t.id === stage.templateId);
    const values = reservationValues({
      customerName,
      propertyName: property.name,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      checkinTime: property.defaultCheckinTime,
      checkoutTime: property.defaultCheckoutTime,
      guests: r.guests,
      customer: c,
      customerNotStaying: r.customerNotStaying,
      companions: template ? companionsOf(db, r.id) : [],
      carPlate: r.carPlate,
      carModel: r.carModel,
    });
    return {
      reservationId: r.id,
      stageId: stage.id,
      customerName,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      guests: r.guests,
      channel: { name: channelName, icon: channelIcon },
      doneTaskIds: done.filter((d) => d.reservationId === r.id).map((d) => d.taskId),
      message: template ? { title: template.title, text: fillTemplate(template.text, values) } : null,
    };
  });
  const closed = rows
    .filter(({ r, card }) => card?.closedAt && r.checkOut >= addDays(today, -CLOSED_DAYS))
    .map(({ r, customerName }) => ({ reservationId: r.id, customerName, checkIn: r.checkIn, checkOut: r.checkOut }));
  return { ok: true, stages, cards, closed };
}

// ---- Etapas ----

function setupDenied(db: Db, actor: Actor, propertyId: number): Failure | null {
  if (!can(actor.role, "pipeline_setup", "write")) return noPermission;
  if (!visibleProperty(db, actor, propertyId)) return notFound("Imóvel");
  return null;
}

function stageForSetup(db: Db, actor: Actor, id: number) {
  const stage = db.select().from(pipelineStage).where(eq(pipelineStage.id, id)).get();
  if (!can(actor.role, "pipeline_setup", "write")) return { failure: noPermission as Failure };
  if (!stage || !visibleProperty(db, actor, stage.propertyId)) return { failure: notFound("Etapa") };
  return { stage };
}

export function createSuggestedStages(db: Db, actor: Actor, propertyId: number): { ok: true } | Failure {
  const denied = setupDenied(db, actor, propertyId);
  if (denied) return denied;
  db.transaction((tx) => {
    if (tx.select().from(pipelineStage).where(eq(pipelineStage.propertyId, propertyId)).get()) return;
    SUGGESTED.forEach((s, position) => {
      const { id } = tx.insert(pipelineStage).values({ propertyId, name: s.name, position }).returning().get();
      tx.insert(pipelineTask).values(s.tasks.map((title, i) => ({ stageId: id, title, position: i }))).run();
    });
  });
  return { ok: true };
}

export type StageData = { name: string; /** Uma Tarefa por linha. */ tasks: string; templateId: number | null };

/** Cria (sem `id`) ou edita uma Etapa. A Tarefa que continua com o mesmo texto mantém o que já foi marcado. */
export function saveStage(db: Db, actor: Actor, propertyId: number, d: StageData, id?: number): { ok: true; id: number } | Failure {
  const denied = setupDenied(db, actor, propertyId);
  if (denied) return denied;
  const name = d.name.trim();
  const titles = [...new Set(d.tasks.split("\n").map((t) => t.trim()).filter(Boolean))];
  if (!name) return invalid("Dê um nome à etapa.");
  if (name.length > MAX_NAME) return invalid(`O nome pode ter no máximo ${MAX_NAME} caracteres.`);
  if (titles.length > MAX_TASKS) return invalid(`Uma etapa pode ter no máximo ${MAX_TASKS} tarefas.`);
  if (titles.some((t) => t.length > MAX_TASK)) return invalid(`Cada tarefa pode ter no máximo ${MAX_TASK} caracteres.`);
  if (d.templateId !== null) {
    const template = db.select().from(messageTemplate).where(eq(messageTemplate.id, d.templateId)).get();
    if (template?.propertyId !== propertyId) return notFound("Modelo");
  }
  const current = stagesOf(db, propertyId);
  const existing = current.find((s) => s.id === id);
  if (id !== undefined && !existing) return notFound("Etapa");
  if (id === undefined && current.length >= MAX_STAGES) return invalid(`A esteira pode ter no máximo ${MAX_STAGES} etapas.`);

  return db.transaction((tx) => {
    let stageId = id;
    if (stageId === undefined) {
      const last = tx.select().from(pipelineStage).where(eq(pipelineStage.propertyId, propertyId)).all();
      const position = Math.max(-1, ...last.map((s) => s.position)) + 1;
      stageId = tx.insert(pipelineStage).values({ propertyId, name, position, templateId: d.templateId }).returning().get().id;
    } else {
      tx.update(pipelineStage).set({ name, templateId: d.templateId }).where(eq(pipelineStage.id, stageId)).run();
    }
    for (const task of existing?.tasks ?? []) {
      if (!titles.includes(task.title)) tx.delete(pipelineTask).where(eq(pipelineTask.id, task.id)).run();
    }
    titles.forEach((title, position) => {
      const kept = existing?.tasks.find((t) => t.title === title);
      if (kept) tx.update(pipelineTask).set({ position }).where(eq(pipelineTask.id, kept.id)).run();
      else tx.insert(pipelineTask).values({ stageId, title, position }).run();
    });
    return { ok: true as const, id: stageId };
  });
}

export function moveStage(db: Db, actor: Actor, id: number, step: -1 | 1): { ok: true } | Failure {
  const { stage, failure } = stageForSetup(db, actor, id);
  if (failure) return failure;
  const stages = stagesOf(db, stage.propertyId);
  const from = stages.findIndex((s) => s.id === id);
  const to = from + step;
  if (to < 0 || to >= stages.length) return { ok: true };
  [stages[from], stages[to]] = [stages[to], stages[from]];
  db.transaction((tx) => {
    stages.forEach((s, position) => tx.update(pipelineStage).set({ position }).where(eq(pipelineStage.id, s.id)).run());
  });
  return { ok: true };
}

/** Os cartões que estavam nela voltam para a primeira Etapa. */
export function removeStage(db: Db, actor: Actor, id: number): { ok: true } | Failure {
  const { failure } = stageForSetup(db, actor, id);
  if (failure) return failure;
  db.delete(pipelineStage).where(eq(pipelineStage.id, id)).run();
  return { ok: true };
}

// ---- Cartões ----

function reservationForCard(db: Db, actor: Actor, id: number) {
  if (!can(actor.role, "pipeline", "write")) return { failure: noPermission as Failure };
  const r = db.select().from(reservation).where(eq(reservation.id, id)).get();
  if (!r || r.state === "cancelled" || !visibleProperty(db, actor, r.propertyId)) return { failure: notFound("Reserva") };
  return { r };
}

export function moveCard(db: Db, actor: Actor, reservationId: number, stageId: number): { ok: true } | Failure {
  const { r, failure } = reservationForCard(db, actor, reservationId);
  if (failure) return failure;
  const stage = db.select().from(pipelineStage).where(eq(pipelineStage.id, stageId)).get();
  if (stage?.propertyId !== r.propertyId) return notFound("Etapa");
  db.insert(pipelineCard)
    .values({ reservationId, stageId, closedAt: null })
    .onConflictDoUpdate({ target: pipelineCard.reservationId, set: { stageId, closedAt: null } })
    .run();
  return { ok: true };
}

/** Encerrar tira o cartão do quadro; reabrir devolve para a Etapa em que estava. */
export function setCardClosed(db: Db, actor: Actor, reservationId: number, closed: boolean, now = new Date()): { ok: true } | Failure {
  const { failure } = reservationForCard(db, actor, reservationId);
  if (failure) return failure;
  const closedAt = closed ? now : null;
  db.insert(pipelineCard).values({ reservationId, closedAt }).onConflictDoUpdate({ target: pipelineCard.reservationId, set: { closedAt } }).run();
  return { ok: true };
}

export function setTaskDone(db: Db, actor: Actor, reservationId: number, taskId: number, done: boolean): { ok: true } | Failure {
  const { r, failure } = reservationForCard(db, actor, reservationId);
  if (failure) return failure;
  const task = db
    .select({ propertyId: pipelineStage.propertyId })
    .from(pipelineTask)
    .innerJoin(pipelineStage, eq(pipelineStage.id, pipelineTask.stageId))
    .where(eq(pipelineTask.id, taskId))
    .get();
  if (task?.propertyId !== r.propertyId) return notFound("Tarefa");
  if (done) db.insert(pipelineTaskDone).values({ reservationId, taskId }).onConflictDoNothing().run();
  else db.delete(pipelineTaskDone).where(and(eq(pipelineTaskDone.reservationId, reservationId), eq(pipelineTaskDone.taskId, taskId))).run();
  return { ok: true };
}
