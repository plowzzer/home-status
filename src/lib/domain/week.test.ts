import { describe, expect, it } from "vitest";
import { buildWeek, dayLabel, formatHour, periodStart, type WeekBlock, type WeekProperty, type WeekReservation } from "./week";

const house: WeekProperty = { id: 1, name: "Casa da Praia", checkInTime: "15:00", checkOutTime: "11:00" };
const apartment: WeekProperty = { id: 2, name: "Apto Centro", checkInTime: "14:00", checkOutTime: "11:00" };
const chalet: WeekProperty = { id: 3, name: "Chalé da Serra", checkInTime: "16:00", checkOutTime: "10:00" };
const complete = { customer: false, amount: false };

function reservation(id: number, propertyId: number, checkIn: string, checkOut: string, extra: Partial<WeekReservation> = {}): WeekReservation {
  return { id, propertyId, checkIn, checkOut, guests: 2, channel: "Airbnb", customerName: `Hóspede ${id}`, missing: complete, ...extra };
}

describe("periodStart", () => {
  it("começa ontem, mesmo virando o mês", () => {
    expect(periodStart("2026-12-09")).toBe("2026-12-08");
    expect(periodStart("2027-01-01")).toBe("2026-12-31");
  });
});

describe("textos", () => {
  it("formata horário e dia", () => {
    expect(formatHour("16:00")).toBe("16h");
    expect(formatHour("08:30")).toBe("8h30");
    expect(dayLabel("2026-12-12")).toBe("sábado 12");
  });
});

describe("buildWeek", () => {
  const today = "2026-12-09"; // o período é 8 a 12
  const base = { today, properties: [house, apartment, chalet] };

  it("lista ontem, hoje e os três dias seguintes", () => {
    const week = buildWeek({ ...base, reservations: [], blocks: [] });
    expect(week.days.map((d) => d.date)).toEqual(["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"]);
    expect(week.start).toBe("2026-12-08");
    expect(week.end).toBe("2026-12-13");
    expect(week.days.every((d) => d.events.length === 0)).toBe(true);
  });

  it("mostra hoje quem está hospedado, sem contar como chegada nem saída", () => {
    const week = buildWeek({
      ...base,
      reservations: [reservation(1, 1, "2026-12-08", "2026-12-10"), reservation(2, 2, "2026-12-09", "2026-12-11"), reservation(3, 3, "2026-12-05", "2026-12-09")],
      blocks: [],
    });
    const kinds = Object.fromEntries(week.days.map((d) => [d.date, d.events.map((e) => e.kind)]));
    expect(kinds["2026-12-09"]).toEqual(["departure", "arrival", "stay"]);
    expect(kinds["2026-12-08"]).toEqual(["arrival"]); // só hoje ganha a linha
    expect(kinds["2026-12-10"]).toEqual(["departure"]);
    expect(week.days[1].events[2]).toMatchObject({ propertyName: "Casa da Praia", checkOut: "2026-12-10", time: "11:00" });
    expect(week.counters.arrivals).toBe(2);
    expect(week.counters.departures).toBe(3);
  });

  it("conta chegadas e saídas só do período", () => {
    const week = buildWeek({
      ...base,
      reservations: [
        reservation(1, 3, "2026-12-07", "2026-12-10"), // chegou antes, sai quinta
        reservation(2, 2, "2026-12-01", "2026-12-08"), // saiu ontem
        reservation(3, 1, "2026-12-09", "2026-12-13"), // chega hoje, sai depois do período
      ],
      blocks: [],
    });
    expect(week.counters.arrivals).toBe(1);
    expect(week.counters.departures).toBe(2);
    expect(week.counters.departureDates).toEqual(["2026-12-08", "2026-12-10"]);
  });

  it("mostra horário padrão do imóvel e ordena saídas, chegadas e bloqueios", () => {
    const week = buildWeek({
      ...base,
      reservations: [reservation(1, 3, "2026-12-09", "2026-12-12"), reservation(2, 2, "2026-12-05", "2026-12-09")],
      blocks: [{ id: 7, propertyId: 1, start: "2026-12-09", end: "2026-12-13", reason: "Manutenção" }],
    });
    const wednesday = week.days.find((d) => d.date === "2026-12-09")!;
    expect(wednesday.events.map((e) => e.kind)).toEqual(["departure", "arrival", "block"]);
    expect(wednesday.events[0]).toMatchObject({ propertyName: "Apto Centro", time: "11:00" });
    expect(wednesday.events[1]).toMatchObject({ propertyName: "Chalé da Serra", time: "16:00" });
    expect(wednesday.events[2]).toMatchObject({ kind: "block", reason: "Manutenção", lastNight: "2026-12-12" });
  });

  it("um bloqueio aparece só no dia em que começa, ou no primeiro dia do período se já vinha de antes", () => {
    const blocks: WeekBlock[] = [
      { id: 1, propertyId: 1, start: "2026-12-10", end: "2026-12-12", reason: "" },
      { id: 2, propertyId: 2, start: "2026-12-01", end: "2026-12-10", reason: "Obra" },
    ];
    const week = buildWeek({ ...base, reservations: [], blocks });
    const withBlock = week.days.filter((d) => d.events.length > 0).map((d) => [d.date, d.events.length]);
    expect(withBlock).toEqual([
      ["2026-12-08", 1],
      ["2026-12-10", 1],
    ]);
  });

  it("calcula as noites ocupadas só dentro do período e não conta bloqueios", () => {
    const week = buildWeek({
      ...base,
      reservations: [
        reservation(1, 1, "2026-12-04", "2026-12-10"), // 8 e 9 dentro: 2 noites
        reservation(2, 2, "2026-12-11", "2026-12-20"), // 11 e 12 dentro: 2 noites
        reservation(3, 3, "2026-12-08", "2026-12-11"), // 3 noites
      ],
      blocks: [{ id: 1, propertyId: 1, start: "2026-12-10", end: "2026-12-14", reason: "" }],
    });
    expect(week.counters.occupiedNights).toBe(7);
    expect(week.counters.availableNights).toBe(15);
  });

  it("marca a virada: saída e chegada no mesmo dia, no mesmo imóvel", () => {
    const week = buildWeek({
      ...base,
      reservations: [reservation(1, 1, "2026-12-08", "2026-12-12"), reservation(2, 1, "2026-12-12", "2026-12-15"), reservation(3, 2, "2026-12-12", "2026-12-14")],
      blocks: [],
    });
    expect(week.counters.turnovers).toEqual([{ date: "2026-12-12", propertyName: "Casa da Praia" }]);
    const saturday = week.days.find((d) => d.date === "2026-12-12")!;
    const departure = saturday.events.find((e) => e.kind === "departure");
    expect(departure).toMatchObject({ turnover: true });
  });

  it("apanha as chegadas incompletas, da mais próxima para a mais distante", () => {
    const week = buildWeek({
      ...base,
      reservations: [
        reservation(1, 1, "2026-12-12", "2026-12-14", { customerName: undefined, missing: { customer: true, amount: true } }),
        reservation(2, 3, "2026-12-09", "2026-12-11", { missing: { customer: false, amount: true } }),
        reservation(3, 2, "2026-12-10", "2026-12-11"),
      ],
      blocks: [],
    });
    expect(week.incompleteArrivals.map((a) => [a.date, a.reservationId])).toEqual([
      ["2026-12-09", 2],
      ["2026-12-12", 1],
    ]);
    expect(week.rows[0].cells.find((c) => c.date === "2026-12-12")!.cell).toMatchObject({ type: "reservation", incomplete: true });
  });

  it("monta uma linha por imóvel: livre, reserva por canal ou bloqueio", () => {
    const week = buildWeek({
      ...base,
      reservations: [reservation(1, 1, "2026-12-09", "2026-12-11", { channel: "Booking" })],
      blocks: [{ id: 1, propertyId: 1, start: "2026-12-12", end: "2026-12-13", reason: "" }],
    });
    const cells = week.rows[0].cells.map((c) => c.cell.type);
    expect(cells).toEqual(["free", "reservation", "reservation", "free", "block"]);
    expect(week.rows[0].cells[1].cell).toMatchObject({ channel: "Booking" });
    expect(week.rows[1].cells.every((c) => c.cell.type === "free")).toBe(true);
  });

  it("ignora reservas de imóveis que não estão na lista (não visíveis)", () => {
    const week = buildWeek({ today, properties: [house], reservations: [reservation(1, 2, "2026-12-09", "2026-12-10")], blocks: [] });
    expect(week.counters.arrivals).toBe(0);
    expect(week.counters.availableNights).toBe(5);
  });
});
