import { describe, expect, it } from "vitest";
import { buildMonth } from "./calendar";

const adjustments = [{ id: 1, start: "2026-12-20", end: "2027-01-03", priceCents: 55000, minimumStay: 5 }];
const reservations = [
  { id: 10, checkIn: "2026-11-29", checkOut: "2026-12-02", cancelled: false },
  { id: 11, checkIn: "2026-12-30", checkOut: "2027-01-02", cancelled: false },
  { id: 12, checkIn: "2026-12-10", checkOut: "2026-12-12", cancelled: true },
];
const blocks = [{ id: 20, checkIn: "2026-12-15", checkOut: "2026-12-17" }];
const data = { basePrice: 30000, adjustments, reservations, blocks };

describe("montarMes", () => {
  const days = buildMonth({ year: 2026, month: 12 }, data, true);

  it("gera um dia para cada dia do mês", () => {
    expect(days).toHaveLength(31);
    expect(days[0].date).toBe("2026-12-01");
    expect(days[30].date).toBe("2026-12-31");
  });
  it("reserva que entra no mês anterior ocupa as noites de 1/12 e marca a saída em 2/12", () => {
    expect(days[0].night).toEqual({ type: "reservation", id: 10 });
    expect(days[1].night).toBeNull();
    expect(days[1].checkOuts).toEqual([10]);
  });
  it("reserva que sai no mês seguinte ocupa até 31/12", () => {
    expect(days[29].night).toEqual({ type: "reservation", id: 11 });
    expect(days[30].night).toEqual({ type: "reservation", id: 11 });
  });
  it("bloqueio ocupa a noite, mas a data final fica livre", () => {
    expect(days[14].night).toEqual({ type: "block", id: 20 });
    expect(days[15].night).toEqual({ type: "block", id: 20 });
    expect(days[16].night).toBeNull();
  });
  it("reserva cancelada não ocupa nada", () => {
    expect(days[9].night).toBeNull();
    expect(days[11].checkOuts).toEqual([]);
  });
  it("traz preço do dia e marca os dias com ajuste", () => {
    expect(days[0].priceCents).toBe(30000);
    expect(days[0].withAdjustment).toBe(false);
    expect(days[19].priceCents).toBe(55000);
    expect(days[19].withAdjustment).toBe(true);
    expect(days[19].minimumStay).toBe(5);
  });

  it("sem permissão de valores, nenhum preço nem ajuste vaza", () => {
    const noValues = buildMonth({ year: 2026, month: 12 }, data, false);
    for (const d of noValues) {
      expect(d).not.toHaveProperty("precoCentavos");
      expect(d.withAdjustment).toBe(false);
      expect(d.minimumStay).toBeNull();
    }
    expect(JSON.stringify(noValues)).not.toMatch(/55000|30000/);
    expect(noValues[0].night).toEqual({ type: "reservation", id: 10 });
  });
});
