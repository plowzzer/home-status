// Ferramentas de gravação: só criam e alteram, pelos mesmos serviços (e validações) das telas. Apagar,
// desistência, usuários, canais e backup ficam de fora. As respostas trazem só ids e avisos.
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { customer, installment, reservation } from "@/db/schema";
import { addAmenity, getSheet, saveAmenities, updateSheet } from "@/lib/property-sheet/service";
import { createAdjustment, createBlock, createProperty, createReservation, updateProperty, updateStay } from "@/lib/calendar/service";
import { createCustomer, CUSTOMER_TEXT_FIELDS, linkCustomer, updateCustomer, type CustomerData } from "@/lib/customers/service";
import { addCompanion, companionsOf, saveStayDetails, updateCompanion } from "@/lib/guests/service";
import { createCategory, createEntry, registerPayout } from "@/lib/finance/service";
import { createTemplate, updateTemplate } from "@/lib/messages/service";
import { createSuggestedStages, getBoard, moveCard, saveStage, setCardClosed, setTaskDone } from "@/lib/pipeline/service";
import { changePriceRule, createPriceRule } from "@/lib/pricing/service";
import { addNote, setReservationCode } from "@/lib/reservations/service";
import { AMENITY_CATEGORIES, AMENITY_STATUSES } from "@/lib/domain/amenities";
import { installmentsTotal, reschedule } from "@/lib/domain/installments";
import { ACCESS_FIELDS, COUNT_FIELDS, DESCRIPTION_FIELDS } from "@/lib/domain/property-sheet";
import { todayOf } from "@/lib/calendar/service";
import { cents, date, id, must, time, tool, ToolError, type Tool } from "./tool";

const shape = <K extends string, S extends z.ZodType>(keys: readonly K[], schema: S) => Object.fromEntries(keys.map((k) => [k, schema])) as Record<K, S>;

const sheetShape = {
  propertyType: z.string().optional(),
  address: z.string().optional(),
  bedsDetail: z.string().optional(),
  ...shape(Object.keys(DESCRIPTION_FIELDS) as (keyof typeof DESCRIPTION_FIELDS)[], z.string().optional()),
  ...shape(Object.keys(ACCESS_FIELDS) as (keyof typeof ACCESS_FIELDS)[], z.string().optional()),
  ...shape(Object.keys(COUNT_FIELDS) as (keyof typeof COUNT_FIELDS)[], z.number().nullable().optional()),
};

const customerShape = {
  ...shape(CUSTOMER_TEXT_FIELDS, z.string().optional()),
  doNotAcceptAgain: z.boolean().optional(),
};

const listings = z.array(z.object({ channelId: id, listingId: z.string() })).optional();
const categories = AMENITY_CATEGORIES.map((c) => c.key) as [string, ...string[]];

const priceRule = {
  weekdays: z.array(z.number().int().min(0).max(6)).describe("0 = domingo … 6 = sábado"),
  kind: z.enum(["percent", "fixed"]),
  value: z.number().int(),
  effectiveFrom: date,
};

function customerData(base: Partial<CustomerData>, patch: Record<string, unknown>): CustomerData {
  const data: Record<string, unknown> = { name: base.name ?? "", doNotAcceptAgain: base.doNotAcceptAgain ?? false };
  for (const field of CUSTOMER_TEXT_FIELDS) data[field] = base[field] ?? "";
  for (const [key, value] of Object.entries(patch)) if (value !== undefined) data[key] = value;
  return data as CustomerData;
}

/** Quem grava não lê estes campos: texto vazio é ignorado, para nada ser apagado às cegas. */
const filled = <T extends Record<string, unknown>>(patch: T) => Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined && v !== "")) as Partial<T>;

function stay(db: Db, reservationId: number) {
  const r = db.select().from(reservation).where(eq(reservation.id, reservationId)).get();
  if (!r) throw new ToolError("Reserva não encontrada.");
  return r;
}

export const WRITE_TOOLS: Tool[] = [
  tool({
    name: "create_property",
    level: "write",
    title: "Cadastrar imóvel",
    description: "Cria um imóvel.",
    input: { name: z.string(), checkinTime: time, checkoutTime: time, basePriceCents: cents, channelIds: z.array(id).optional(), listings },
    run: ({ db, actor, now }, d) => ({ propertyId: must(createProperty(db, actor, d, now)).id }),
  }),
  tool({
    name: "update_property",
    level: "write",
    title: "Alterar imóvel",
    description: "Altera nome, horários, preço-base, canais, IDs de anúncio ou ativa e desativa. Só o que for enviado muda; channelIds substitui a lista inteira.",
    input: { propertyId: id, name: z.string().optional(), checkinTime: time.optional(), checkoutTime: time.optional(), basePriceCents: cents.optional(), active: z.boolean().optional(), channelIds: z.array(id).optional(), listings },
    run: ({ db, actor }, { propertyId, ...d }) => void must(updateProperty(db, actor, propertyId, d)),
  }),
  tool({
    name: "update_property_sheet",
    level: "write",
    title: "Alterar ficha do imóvel",
    description: "Preenche ou corrige campos da ficha. Só os campos enviados mudam; texto vazio apaga o campo.",
    input: { propertyId: id, ...sheetShape },
    run: ({ db, actor }, { propertyId, ...data }) => {
      const sent = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
      must(updateSheet(db, actor, propertyId as number, sent));
    },
  }),
  tool({
    name: "set_amenities",
    level: "write",
    title: "Marcar comodidades",
    description: "Marca comodidades como tem (yes), não tem (no) ou não informado (unknown). Use key (lista pronta) ou id (acrescentada), como vêm em get_property_sheet. As não enviadas ficam como estão; sem note, a observação atual fica.",
    input: { propertyId: id, amenities: z.array(z.object({ key: z.string().nullable(), id: id.nullable().default(null), status: z.enum(AMENITY_STATUSES), note: z.string().optional() })) },
    run: ({ db, actor }, { propertyId, amenities }) => {
      const current = must(getSheet(db, actor, propertyId)).amenities;
      const marks = amenities.map((m) => ({ ...m, note: m.note ?? current.find((a) => (m.key !== null ? a.key === m.key : a.id === m.id))?.note ?? "" }));
      must(saveAmenities(db, actor, propertyId, marks));
    },
  }),
  tool({
    name: "add_amenity",
    level: "write",
    title: "Acrescentar comodidade",
    description: "Acrescenta uma comodidade que não está na lista pronta.",
    input: { propertyId: id, category: z.enum(categories), name: z.string(), note: z.string().default("") },
    run: ({ db, actor }, { propertyId, ...d }) => void must(addAmenity(db, actor, propertyId, d)),
  }),
  tool({
    name: "create_reservation",
    level: "write",
    title: "Lançar reserva",
    description: "Lança uma reserva. grossAmountCents null usa o valor sugerido pelo calendário. Para hóspede novo, envie newCustomer; para um já cadastrado, customerId.",
    input: {
      propertyId: id,
      channelId: id,
      checkIn: date,
      checkOut: date,
      guests: z.number().int(),
      grossAmountCents: cents.nullable().default(null),
      monthlyAmountCents: cents.nullable().optional(),
      customerId: id.nullable().optional(),
      newCustomer: z.object({ name: z.string(), phone: z.string().optional(), email: z.string().optional() }).optional(),
      externalCode: z.string().optional(),
      note: z.string().optional(),
    },
    run: ({ db, actor, now }, d) => {
      const r = must(createReservation(db, actor, d, now));
      return { reservationId: r.id, warning: r.warning };
    },
  }),
  tool({
    name: "update_stay",
    level: "write",
    title: "Alterar saída ou valor da reserva",
    description: "Muda a data de saída e/ou o Valor bruto. Em reserva mensal o valor vem das parcelas, que acompanham a nova saída.",
    input: { reservationId: id, checkOut: date.optional(), grossAmountCents: cents.optional() },
    run: ({ db, actor }, { reservationId, checkOut, grossAmountCents }) => {
      const r = stay(db, reservationId);
      const current = db.select().from(installment).where(eq(installment.reservationId, reservationId)).all().map((i) => ({ dueDate: i.dueDate, amountCents: i.amountCents }));
      const to = checkOut ?? r.checkOut;
      if (current.length && to < r.checkOut) throw new ToolError("Encurtar essa reserva mexe nas parcelas: faça na tela da reserva.");
      if (current.length && grossAmountCents !== undefined) throw new ToolError("Essa reserva é mensal: o valor é a soma das parcelas, que se ajustam na tela da reserva.");
      const installments = current.length ? reschedule(current, { checkIn: r.checkIn, from: r.checkOut, to }, r.monthlyAmountCents) : [];
      must(
        updateStay(db, actor, reservationId, {
          checkOut: to,
          grossAmountCents: installments.length ? installmentsTotal(installments) : (grossAmountCents ?? r.grossAmountCents),
          installments,
          monthlyAmountCents: r.monthlyAmountCents,
        }),
      );
    },
  }),
  tool({
    name: "set_reservation_code",
    level: "write",
    title: "Código da reserva no canal",
    description: "Grava o código que o canal deu à reserva.",
    input: { reservationId: id, code: z.string() },
    run: ({ db, actor }, { reservationId, code }) => void must(setReservationCode(db, actor, reservationId, code)),
  }),
  tool({
    name: "add_note",
    level: "write",
    title: "Anotar na reserva",
    description: "Acrescenta uma anotação à reserva.",
    input: { reservationId: id, text: z.string() },
    run: ({ db, actor, now }, { reservationId, text }) => ({ noteId: must(addNote(db, actor, reservationId, text, now)).id }),
  }),
  tool({
    name: "create_customer",
    level: "write",
    title: "Cadastrar cliente",
    description: "Cadastra um cliente.",
    input: { ...customerShape, name: z.string() },
    run: ({ db, actor, now }, d) => ({ customerId: must(createCustomer(db, actor, customerData({}, d), now)).id }),
  }),
  tool({
    name: "update_customer",
    level: "write",
    title: "Alterar cliente",
    description: "Altera o cadastro. Só os campos preenchidos mudam; texto vazio é ignorado (para apagar um campo, use a tela). O cadastro atual não é devolvido.",
    input: { customerId: id, ...customerShape, name: z.string().optional() },
    run: ({ db, actor, now }, { customerId, ...patch }) => {
      const current = db.select().from(customer).where(eq(customer.id, customerId as number)).get();
      must(updateCustomer(db, actor, customerId as number, customerData(current ?? {}, filled(patch)), now));
    },
  }),
  tool({
    name: "link_customer",
    level: "write",
    title: "Ligar cliente à reserva",
    description: "Define o cliente de uma reserva.",
    input: { reservationId: id, customerId: id },
    run: ({ db, actor }, { reservationId, customerId }) => ({ warning: must(linkCustomer(db, actor, reservationId, customerId)).warning }),
  }),
  tool({
    name: "add_companion",
    level: "write",
    title: "Acrescentar hóspede",
    description: "Acrescenta um acompanhante à lista de hóspedes da reserva.",
    input: { reservationId: id, name: z.string(), document: z.string().default(""), birthDate: z.string().default("") },
    run: ({ db, actor, now }, { reservationId, ...person }) => ({ companionId: must(addCompanion(db, actor, reservationId, person, now)).id }),
  }),
  tool({
    name: "update_companion",
    level: "write",
    title: "Alterar hóspede",
    description: "Altera um acompanhante. Só os campos preenchidos mudam; texto vazio é ignorado.",
    input: { reservationId: id, companionId: id, name: z.string().optional(), document: z.string().optional(), birthDate: z.string().optional() },
    run: ({ db, actor, now }, { reservationId, companionId, name, document, birthDate }) => {
      const p = companionsOf(db, reservationId).find((c) => c.id === companionId);
      if (!p) throw new ToolError("Hóspede não encontrado nessa reserva.");
      must(updateCompanion(db, actor, companionId, { name: name || p.name, document: document || p.document, birthDate: birthDate || p.birthDate }, now));
    },
  }),
  tool({
    name: "update_stay_details",
    level: "write",
    title: "Carro e número de hóspedes",
    description: "Placa e modelo do carro, número de hóspedes e se o cliente não vai se hospedar. Só o que for enviado muda.",
    input: { reservationId: id, carPlate: z.string().optional(), carModel: z.string().optional(), customerNotStaying: z.boolean().optional(), guests: z.number().int().optional() },
    run: ({ db, actor }, { reservationId, carPlate, carModel, customerNotStaying, guests }) => {
      const r = stay(db, reservationId);
      must(saveStayDetails(db, actor, reservationId, { carPlate: carPlate || r.carPlate, carModel: carModel || r.carModel, customerNotStaying: customerNotStaying ?? r.customerNotStaying, guests }));
    },
  }),
  tool({
    name: "create_block",
    level: "write",
    title: "Bloquear datas",
    description: "Bloqueia noites no calendário.",
    input: { propertyId: id, firstNight: date, lastNight: date, reason: z.string().default("") },
    run: ({ db, actor, now }, d) => ({ blockId: must(createBlock(db, actor, d, now)).id }),
  }),
  tool({
    name: "create_price_adjustment",
    level: "write",
    title: "Ajustar preço de um período",
    description: "Define o preço da noite (e a estadia mínima) de um período.",
    input: { propertyId: id, firstNight: date, lastNight: date, priceCents: cents, minimumStay: z.number().int().nullable().default(null) },
    run: ({ db, actor, now }, d) => ({ adjustmentId: must(createAdjustment(db, actor, d, now)).id }),
  }),
  tool({
    name: "create_price_rule",
    level: "write",
    title: "Criar regra de preço",
    description: "Regra de preço por dia da semana. Veja list_prices para o formato das existentes.",
    input: { propertyId: id, ...priceRule },
    run: ({ db, actor, now }, { propertyId, ...d }) => ({ ruleId: must(createPriceRule(db, actor, propertyId, d as never, now)).id }),
  }),
  tool({
    name: "change_price_rule",
    level: "write",
    title: "Alterar regra de preço",
    description: "Nova versão de uma regra, a partir de effectiveFrom.",
    input: { ruleId: id, ...priceRule },
    run: ({ db, actor, now }, { ruleId, ...d }) => void must(changePriceRule(db, actor, ruleId, d as never, now)),
  }),
  tool({
    name: "create_finance_category",
    level: "write",
    title: "Criar categoria",
    description: "Cria uma categoria do financeiro (direction: in = entrada, out = saída).",
    input: { name: z.string(), direction: z.enum(["in", "out"]) },
    run: ({ db, actor }, d) => ({ categoryId: must(createCategory(db, actor, d)).id }),
  }),
  tool({
    name: "create_finance_entry",
    level: "write",
    title: "Registrar lançamento",
    description: "Registra uma entrada ou saída (a direção vem da categoria). propertyId e reservationId são opcionais.",
    input: { date, amountCents: cents, categoryId: id, propertyId: id.nullable().default(null), reservationId: id.nullable().default(null), note: z.string().default("") },
    run: ({ db, actor, now }, d) => ({ entryId: must(createEntry(db, actor, d, now)).id }),
  }),
  tool({
    name: "register_payout",
    level: "write",
    title: "Registrar recebimento",
    description: "Registra o que entrou de uma reserva e a taxa da plataforma.",
    input: { reservationId: id, date, receivedCents: cents, feeCents: cents.default(0), note: z.string().default("") },
    run: ({ db, actor, now }, { reservationId, ...d }) => void must(registerPayout(db, actor, reservationId, d, now)),
  }),
  tool({
    name: "create_message_template",
    level: "write",
    title: "Criar modelo de mensagem",
    description: "Cria um modelo de mensagem de um imóvel.",
    input: { propertyId: id, title: z.string(), text: z.string() },
    run: ({ db, actor, now }, d) => {
      const r = must(createTemplate(db, actor, d, now));
      return { templateId: r.id, warning: r.warning };
    },
  }),
  tool({
    name: "update_message_template",
    level: "write",
    title: "Alterar modelo de mensagem",
    description: "Substitui o título e o texto de um modelo.",
    input: { templateId: id, title: z.string(), text: z.string() },
    run: ({ db, actor }, { templateId, ...d }) => ({ warning: must(updateTemplate(db, actor, templateId, d)).warning }),
  }),
  tool({
    name: "create_suggested_stages",
    level: "write",
    title: "Criar etapas sugeridas",
    description: "Cria a esteira padrão de um imóvel que ainda não tem etapas.",
    input: { propertyId: id },
    run: ({ db, actor }, { propertyId }) => void must(createSuggestedStages(db, actor, propertyId)),
  }),
  tool({
    name: "create_stage",
    level: "write",
    title: "Criar etapa",
    description: "Cria uma etapa na esteira.",
    input: { propertyId: id, name: z.string(), tasks: z.array(z.string()).default([]), templateId: id.nullable().default(null) },
    run: ({ db, actor }, { propertyId, name, tasks, templateId }) => ({ stageId: must(saveStage(db, actor, propertyId, { name, tasks: tasks.join("\n"), templateId })).id }),
  }),
  tool({
    name: "add_stage_tasks",
    level: "write",
    title: "Acrescentar tarefas",
    description: "Acrescenta tarefas a uma etapa; as que já existem ficam.",
    input: { propertyId: id, stageId: id, tasks: z.array(z.string()) },
    run: ({ db, actor, now }, { propertyId, stageId, tasks }) => {
      const stage = must(getBoard(db, actor, propertyId, todayOf(now))).stages.find((s) => s.id === stageId);
      if (!stage) throw new ToolError("Etapa não encontrada.");
      must(saveStage(db, actor, propertyId, { name: stage.name, templateId: stage.templateId, tasks: [...stage.tasks.map((t) => t.title), ...tasks].join("\n") }, stageId));
    },
  }),
  tool({
    name: "move_card",
    level: "write",
    title: "Mover reserva na esteira",
    description: "Move uma reserva para outra etapa.",
    input: { reservationId: id, stageId: id },
    run: ({ db, actor }, { reservationId, stageId }) => void must(moveCard(db, actor, reservationId, stageId)),
  }),
  tool({
    name: "set_task_done",
    level: "write",
    title: "Marcar tarefa",
    description: "Marca ou desmarca uma tarefa da esteira numa reserva.",
    input: { reservationId: id, taskId: id, done: z.boolean() },
    run: ({ db, actor }, { reservationId, taskId, done }) => void must(setTaskDone(db, actor, reservationId, taskId, done)),
  }),
  tool({
    name: "set_card_closed",
    level: "write",
    title: "Encerrar ou reabrir na esteira",
    description: "Tira a reserva da esteira (closed true) ou a traz de volta.",
    input: { reservationId: id, closed: z.boolean() },
    run: ({ db, actor, now }, { reservationId, closed }) => void must(setCardClosed(db, actor, reservationId, closed, now)),
  }),
];
