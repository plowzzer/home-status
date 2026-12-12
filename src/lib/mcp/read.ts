// Ferramentas de leitura. Cada resposta é montada campo a campo: nada de contato, documento, nascimento, carro,
// observações de cliente ou dinheiro de reserva pode sair daqui. Só os preços da diária são valores.
import { z } from "zod";
import { listCategories } from "@/lib/finance/service";
import { listChannels, listProperties, listingsByProperty, channelsByProperty, listAdjustments, monthCalendar, todayOf } from "@/lib/calendar/service";
import { customerOptions } from "@/lib/customers/service";
import { companionsOf } from "@/lib/guests/service";
import { listTemplates } from "@/lib/messages/service";
import { getBoard } from "@/lib/pipeline/service";
import { listPriceRules } from "@/lib/pricing/service";
import { getSheet } from "@/lib/property-sheet/service";
import { getReservationDetail, listReservations, RESERVATION_SCOPES } from "@/lib/reservations/service";
import { matchesName } from "@/lib/domain/search";
import { id, must, tool, type Tool } from "./tool";

export const READ_TOOLS: Tool[] = [
  tool({
    name: "list_properties",
    level: "read",
    title: "Listar imóveis",
    description: "Imóveis com horários, preço-base da diária, canais e IDs de anúncio. Comece por aqui para saber os ids. Traz também a data de hoje.",
    input: {},
    run: ({ db, actor, now }) => {
      const properties = listProperties(db, actor, { includeInactive: true });
      const channels = channelsByProperty(db, properties.map((p) => p.id));
      const listings = listingsByProperty(db, actor);
      return {
        today: todayOf(now),
        properties: properties.map((p) => ({
          id: p.id,
          name: p.name,
          active: p.active,
          checkinTime: p.defaultCheckinTime,
          checkoutTime: p.defaultCheckoutTime,
          basePriceCents: p.basePriceCents,
          channelIds: channels[p.id],
          listings: listings[p.id] ?? {},
        })),
        channels: listChannels(db).map((c) => ({ id: c.id, name: c.name, active: c.active })),
      };
    },
  }),
  tool({
    name: "get_property_sheet",
    level: "read",
    title: "Ficha do imóvel",
    description: "Tudo sobre o imóvel: descrição, regras, chegada, saída, Wi-Fi, fechadura, contagens e comodidades. Use para responder perguntas de hóspedes.",
    input: { propertyId: id },
    run: ({ db, actor }, { propertyId }) => {
      const sheet = must(getSheet(db, actor, propertyId));
      return { property: { id: sheet.property.id, name: sheet.property.name }, info: sheet.info, amenities: sheet.amenities };
    },
  }),
  tool({
    name: "get_calendar",
    level: "read",
    title: "Calendário do mês",
    description: "Preço de cada noite, reservas e bloqueios de um imóvel num mês. Em reservas e bloqueios, checkOut é o dia da saída (a noite não conta).",
    input: { propertyId: id, year: z.number().int().min(2000).max(2100), month: z.number().int().min(1).max(12) },
    run: ({ db, actor, now }, { propertyId, year, month }) => {
      const c = must(monthCalendar(db, actor, propertyId, { year, month }, now));
      return {
        days: c.days,
        reservations: c.reservations.map((r) => ({ id: r.id, checkIn: r.checkIn, checkOut: r.checkOut, guests: r.guests, channel: r.channel, cancelled: r.cancelled, customer: r.customer })),
        blocks: c.blocks,
      };
    },
  }),
  tool({
    name: "list_reservations",
    level: "read",
    title: "Listar reservas",
    description: "Reservas futuras (upcoming), passadas (past) ou canceladas (cancelled), com o nome do hóspede.",
    input: { scope: z.enum(RESERVATION_SCOPES), propertyId: id.optional() },
    run: ({ db, actor, now }, { scope, propertyId }) => ({
      reservations: must(listReservations(db, actor, { scope, propertyId, today: todayOf(now) })).reservations.map((r) => ({
        id: r.id,
        property: r.property,
        channel: r.channel,
        checkIn: r.checkIn,
        checkOut: r.checkOut,
        guests: r.guests,
        customer: r.customer,
      })),
    }),
  }),
  tool({
    name: "get_reservation",
    level: "read",
    title: "Ver reserva",
    description: "Datas, canal, nomes dos hóspedes, código e anotações de uma reserva.",
    input: { reservationId: id },
    run: ({ db, actor, now }, { reservationId }) => {
      const r = must(getReservationDetail(db, actor, reservationId, now)).reservation;
      return {
        id: r.id,
        property: r.property,
        channel: r.channel,
        checkIn: r.checkIn,
        checkOut: r.checkOut,
        guests: r.guests,
        cancelled: r.cancelled,
        externalCode: r.externalCode,
        customer: r.customer && { id: r.customer.id, name: r.customer.name },
        companions: companionsOf(db, r.id).map((p) => ({ id: p.id, name: p.name })),
        notes: r.notes,
      };
    },
  }),
  tool({
    name: "search_customers",
    level: "read",
    title: "Buscar clientes",
    description: "Id e nome dos clientes, para ligar a uma reserva ou atualizar o cadastro. Contato e documento não são lidos por aqui.",
    input: { search: z.string().default("") },
    run: ({ db, actor }, { search }) => ({
      customers: customerOptions(db, actor)
        .filter((c) => !search.trim() || matchesName(c.name, search))
        .slice(0, 100)
        .map((c) => ({ id: c.id, name: c.name })),
    }),
  }),
  tool({
    name: "list_prices",
    level: "read",
    title: "Regras e ajustes de preço",
    description: "Regras de preço (por dia da semana) e ajustes de preço (por período) de um imóvel.",
    input: { propertyId: id },
    run: ({ db, actor, now }, { propertyId }) => ({
      rules: must(listPriceRules(db, actor, propertyId, now)).rules,
      adjustments: must(listAdjustments(db, actor, propertyId)).adjustments,
    }),
  }),
  tool({
    name: "get_pipeline",
    level: "read",
    title: "Esteira do imóvel",
    description: "Etapas, tarefas e em que etapa está cada reserva.",
    input: { propertyId: id },
    run: ({ db, actor, now }, { propertyId }) => {
      const board = must(getBoard(db, actor, propertyId, todayOf(now)));
      return {
        stages: board.stages,
        cards: board.cards.map((c) => ({
          reservationId: c.reservationId,
          stageId: c.stageId,
          customerName: c.customerName,
          checkIn: c.checkIn,
          checkOut: c.checkOut,
          guests: c.guests,
          channel: c.channel.name,
          doneTaskIds: c.doneTaskIds,
        })),
        closed: board.closed.map((c) => ({ reservationId: c.reservationId, customerName: c.customerName, checkIn: c.checkIn, checkOut: c.checkOut })),
      };
    },
  }),
  tool({
    name: "list_message_templates",
    level: "read",
    title: "Modelos de mensagem",
    description: "Modelos de mensagem, com os marcadores ainda sem preencher.",
    input: { propertyId: id.optional() },
    run: ({ db, actor }, { propertyId }) => ({ templates: must(listTemplates(db, actor, propertyId)).templates }),
  }),
  tool({
    name: "list_finance_categories",
    level: "read",
    title: "Categorias do financeiro",
    description: "Nomes das categorias, para registrar um lançamento. Nenhum valor é lido.",
    input: {},
    run: ({ db, actor }) => ({ categories: must(listCategories(db, actor)).categories.map((c) => ({ id: c.id, name: c.name, direction: c.direction })) }),
  }),
];
