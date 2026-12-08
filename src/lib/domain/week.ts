import { addDays, listNights, nightsBetween, weekday, WEEKDAY_NAMES, type DateString } from "./dates";

// A semana da tela "Esta semana": agenda de chegadas, saídas e bloqueios, contadores e uma linha por imóvel.
// Módulo puro: recebe o que já foi lido (e já filtrado pelo que o usuário pode ver) e só monta a tela.

export type WeekProperty = { id: number; name: string; checkInTime: string; checkOutTime: string };

/** Reserva confirmada (as canceladas ficam de fora). */
export type WeekReservation = {
  id: number;
  propertyId: number;
  checkIn: DateString;
  checkOut: DateString;
  guests: number;
  channel: string;
  customerName?: string;
  /** Falta cliente ou valor bruto. Só quem pode ver ambos sabe disso. */
  missing: { customer: boolean; amount: boolean };
};

export type WeekBlock = { id: number; propertyId: number; start: DateString; end: DateString; reason: string };

export type AgendaEvent =
  | { kind: "departure"; reservationId: number; propertyName: string; channel: string; customerName?: string; time: string; turnover: boolean }
  | {
      kind: "arrival";
      reservationId: number;
      propertyName: string;
      channel: string;
      customerName?: string;
      guests: number;
      time: string;
      incomplete: boolean;
    }
  /** Quem já chegou e ainda não sai. Só entra no dia de hoje, para não repetir a estadia em todos os dias. */
  | { kind: "stay"; reservationId: number; propertyName: string; channel: string; customerName?: string; checkOut: DateString; time: string }
  | { kind: "block"; blockId: number; propertyName: string; reason: string; lastNight: DateString };

export type AgendaDay = { date: DateString; events: AgendaEvent[] };

export type GridCell =
  | { type: "free" }
  | { type: "block" }
  | { type: "reservation"; reservationId: number; channel: string; incomplete: boolean };

export type Week = {
  start: DateString;
  /** Exclusive: o dia seguinte ao último da semana. */
  end: DateString;
  /** A semana, do primeiro ao último dia; vem antes o dia de hoje quando ele cai fora dela. */
  days: AgendaDay[];
  counters: {
    arrivals: number;
    departures: number;
    departureDates: DateString[];
    occupiedNights: number;
    availableNights: number;
    turnovers: { date: DateString; propertyName: string }[];
  };
  /** Chegadas da semana de reservas incompletas, da mais próxima para a mais distante. */
  incompleteArrivals: { date: DateString; reservationId: number; propertyName: string; missing: { customer: boolean; amount: boolean } }[];
  rows: { property: WeekProperty; cells: { date: DateString; cell: GridCell }[] }[];
};

/**
 * A semana vai de segunda a domingo. No domingo já se olha para a semana que começa amanhã:
 * o que sobra do dia aparece à parte, como "Hoje".
 */
export function weekStart(today: DateString): DateString {
  const w = weekday(today);
  return w === 0 ? addDays(today, 1) : addDays(today, -(w - 1));
}

/** "sábado 12" */
export function dayLabel(d: DateString): string {
  return `${WEEKDAY_NAMES[weekday(d)]} ${Number(d.slice(8))}`;
}

export function weekdayName(d: DateString): string {
  return WEEKDAY_NAMES[weekday(d)];
}

/** "16:00" → "16h"; "16:30" → "16h30". */
export function formatHour(time: string): string {
  const [h, m] = time.split(":");
  return m === "00" ? `${Number(h)}h` : `${Number(h)}h${m}`;
}

const ORDER = { departure: 0, arrival: 1, stay: 2, block: 3 } as const;

export function buildWeek(input: {
  today: DateString;
  properties: WeekProperty[];
  reservations: WeekReservation[];
  blocks: WeekBlock[];
}): Week {
  const { today, properties, reservations, blocks } = input;
  const start = weekStart(today);
  const end = addDays(start, 7);
  const weekDates = listNights(start, end);
  const byId = new Map(properties.map((p) => [p.id, p]));
  const live = reservations.filter((r) => byId.has(r.propertyId));
  const liveBlocks = blocks.filter((b) => byId.has(b.propertyId));

  // Dois pontos do mesmo imóvel no mesmo dia: uma saída e uma chegada.
  const turnoverKey = (propertyId: number, date: DateString) => `${propertyId}|${date}`;
  const departuresOn = new Set(live.map((r) => turnoverKey(r.propertyId, r.checkOut)));
  const isTurnover = (propertyId: number, date: DateString) => live.some((r) => r.propertyId === propertyId && r.checkIn === date) && departuresOn.has(turnoverKey(propertyId, date));

  const eventsOn = (date: DateString): AgendaEvent[] => {
    const events: AgendaEvent[] = [];
    for (const r of live) {
      const p = byId.get(r.propertyId)!;
      if (r.checkOut === date) {
        events.push({ kind: "departure", reservationId: r.id, propertyName: p.name, channel: r.channel, customerName: r.customerName, time: p.checkOutTime, turnover: isTurnover(r.propertyId, date) });
      }
      if (r.checkIn === date) {
        events.push({
          kind: "arrival",
          reservationId: r.id,
          propertyName: p.name,
          channel: r.channel,
          customerName: r.customerName,
          guests: r.guests,
          time: p.checkInTime,
          incomplete: r.missing.customer || r.missing.amount,
        });
      }
      if (date === today && r.checkIn < date && date < r.checkOut) {
        events.push({ kind: "stay", reservationId: r.id, propertyName: p.name, channel: r.channel, customerName: r.customerName, checkOut: r.checkOut, time: p.checkOutTime });
      }
    }
    for (const b of liveBlocks) {
      // Um bloqueio aparece no dia em que começa, ou no primeiro dia da semana se já vinha de antes.
      if (b.start <= date && date < b.end && (b.start === date || date === start)) {
        events.push({ kind: "block", blockId: b.id, propertyName: byId.get(b.propertyId)!.name, reason: b.reason, lastNight: addDays(b.end, -1) });
      }
    }
    const name = (e: AgendaEvent) => e.propertyName;
    return events.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || name(a).localeCompare(name(b), "pt-BR"));
  };

  const days: AgendaDay[] = [];
  if (today < start) days.push({ date: today, events: eventsOn(today) });
  for (const date of weekDates) days.push({ date, events: eventsOn(date) });

  const weekDays = days.filter((d) => d.date >= start && d.date < end);
  const arrivals = weekDays.flatMap((d) => d.events.filter((e) => e.kind === "arrival"));
  const departures = weekDays.filter((d) => d.events.some((e) => e.kind === "departure"));
  const departureCount = weekDays.reduce((n, d) => n + d.events.filter((e) => e.kind === "departure").length, 0);

  const occupiedNights = live.reduce((n, r) => {
    const from = r.checkIn > start ? r.checkIn : start;
    const to = r.checkOut < end ? r.checkOut : end;
    return n + Math.max(0, nightsBetween(from, to));
  }, 0);

  const turnovers = weekDays.flatMap((d) =>
    d.events.filter((e): e is Extract<AgendaEvent, { kind: "departure" }> => e.kind === "departure" && e.turnover).map((e) => ({ date: d.date, propertyName: e.propertyName })),
  );

  const incompleteArrivals = weekDays.flatMap((d) =>
    d.events
      .filter((e): e is Extract<AgendaEvent, { kind: "arrival" }> => e.kind === "arrival" && e.incomplete)
      .map((e) => {
        const r = live.find((x) => x.id === e.reservationId)!;
        return { date: d.date, reservationId: r.id, propertyName: e.propertyName, missing: r.missing };
      }),
  );

  const rows = properties.map((property) => ({
    property,
    cells: weekDates.map((date) => {
      const r = live.find((x) => x.propertyId === property.id && x.checkIn <= date && date < x.checkOut);
      const blocked = liveBlocks.some((b) => b.propertyId === property.id && b.start <= date && date < b.end);
      const cell: GridCell = r
        ? { type: "reservation", reservationId: r.id, channel: r.channel, incomplete: r.missing.customer || r.missing.amount }
        : blocked
          ? { type: "block" }
          : { type: "free" };
      return { date, cell };
    }),
  }));

  return {
    start,
    end,
    days,
    counters: {
      arrivals: arrivals.length,
      departures: departureCount,
      departureDates: departures.map((d) => d.date),
      occupiedNights,
      availableNights: properties.length * 7,
      turnovers,
    },
    incompleteArrivals,
    rows,
  };
}
