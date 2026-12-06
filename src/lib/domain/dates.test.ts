import { describe, expect, it } from "vitest";
import { formatDateBr, weekday, daysInMonth, isDate, todayIn, listNights, parseMonth, nightsBetween, addDays, formatPeriod } from "./dates";

describe("ehData", () => {
  it("aceita só datas reais no formato AAAA-MM-DD", () => {
    expect(isDate("2026-12-06")).toBe(true);
    expect(isDate("2028-02-29")).toBe(true);
    expect(isDate("2027-02-29")).toBe(false);
    expect(isDate("2026-13-01")).toBe(false);
    expect(isDate("2026-1-1")).toBe(false);
    expect(isDate("06/12/2026")).toBe(false);
    expect(isDate("")).toBe(false);
  });
});

describe("aritmética de datas", () => {
  it("soma dias atravessando mês e ano", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("conta noites entre entrada e saída", () => {
    expect(nightsBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(nightsBetween("2026-12-10", "2026-12-10")).toBe(0);
  });
  it("lista as noites ocupadas (a saída não conta)", () => {
    expect(listNights("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
  });
  it("dia da semana: 0 = domingo", () => {
    expect(weekday("2026-12-06")).toBe(0);
    expect(weekday("2026-12-07")).toBe(1);
  });
  it("dias do mês, com fevereiro bissexto", () => {
    expect(daysInMonth(2026, 12)).toBe(31);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
  });
});

describe("mesDe", () => {
  it("lê AAAA-MM e rejeita o resto", () => {
    expect(parseMonth("2026-12")).toEqual({ year: 2026, month: 12 });
    expect(parseMonth("2026-13")).toBeNull();
    expect(parseMonth("lixo")).toBeNull();
    expect(parseMonth(undefined)).toBeNull();
  });
});

describe("hojeEm", () => {
  it("usa o fuso configurado para decidir o dia", () => {
    const now = new Date("2026-12-07T01:30:00Z"); // ainda é dia 6 em São Paulo
    expect(todayIn("America/Sao_Paulo", now)).toBe("2026-12-06");
    expect(todayIn("UTC", now)).toBe("2026-12-07");
  });
});

describe("dataBr", () => {
  it("troca para dd/mm/aaaa", () => {
    expect(formatDateBr("2026-12-06")).toBe("06/12/2026");
  });
});

describe("formatPeriod", () => {
  it("escreve o período por extenso, repetindo o mês só quando ele muda", () => {
    expect(formatPeriod("2026-12-07", "2026-12-13")).toBe("7 a 13 de dezembro de 2026");
    expect(formatPeriod("2026-12-28", "2027-01-03")).toBe("28 de dezembro a 3 de janeiro de 2027");
  });
});
