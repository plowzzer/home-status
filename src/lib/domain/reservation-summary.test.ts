import { describe, expect, it } from "vitest";
import { formatShortPeriod, summarizePrices, formatDayMonth, groupByCheckInMonth } from "./reservation-summary";

describe("summarizePrices", () => {
  it("devolve o preço da noite quando todas custam o mesmo", () => {
    expect(summarizePrices([42000, 42000, 42000])).toEqual({ totalCents: 126000, perNightCents: 42000 });
  });

  it("só soma quando os preços variam", () => {
    expect(summarizePrices([42000, 50000])).toEqual({ totalCents: 92000, perNightCents: null });
  });

  it("não inventa preço para zero noites", () => {
    expect(summarizePrices([])).toEqual({ totalCents: 0, perNightCents: null });
  });
});

describe("formatShortPeriod", () => {
  it("escreve o período curto", () => {
    expect(formatShortPeriod("2026-12-22", "2026-12-27")).toBe("22 a 27 dez");
    expect(formatShortPeriod("2026-12-28", "2027-01-03")).toBe("28 dez a 3 jan");
  });
});

describe("lista de reservas", () => {
  it("mostra o dia da semana com dia e mês", () => {
    expect(formatDayMonth("2026-12-22")).toBe("ter, 22/12");
  });

  it("agrupa pelo mês da entrada, na ordem recebida", () => {
    const groups = groupByCheckInMonth([{ checkIn: "2027-01-02" }, { checkIn: "2026-12-30" }, { checkIn: "2026-12-05" }]);
    expect(groups.map((g) => [g.label, g.items.map((i) => i.checkIn)])).toEqual([
      ["Janeiro de 2027", ["2027-01-02"]],
      ["Dezembro de 2026", ["2026-12-30", "2026-12-05"]],
    ]);
  });
});
