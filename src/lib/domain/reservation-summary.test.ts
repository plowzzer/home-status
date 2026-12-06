import { describe, expect, it } from "vitest";
import { formatShortPeriod, summarizePrices } from "./reservation-summary";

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
