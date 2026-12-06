import { describe, expect, it } from "vitest";
import { diaDaSemana, diasDoMes, ehData, hojeEm, listarNoites, mesDe, noitesEntre, somarDias } from "./datas";

describe("ehData", () => {
  it("aceita só datas reais no formato AAAA-MM-DD", () => {
    expect(ehData("2026-12-06")).toBe(true);
    expect(ehData("2028-02-29")).toBe(true);
    expect(ehData("2027-02-29")).toBe(false);
    expect(ehData("2026-13-01")).toBe(false);
    expect(ehData("2026-1-1")).toBe(false);
    expect(ehData("06/12/2026")).toBe(false);
    expect(ehData("")).toBe(false);
  });
});

describe("aritmética de datas", () => {
  it("soma dias atravessando mês e ano", () => {
    expect(somarDias("2026-12-30", 3)).toBe("2027-01-02");
    expect(somarDias("2026-03-01", -1)).toBe("2026-02-28");
    expect(somarDias("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("conta noites entre entrada e saída", () => {
    expect(noitesEntre("2026-12-30", "2027-01-02")).toBe(3);
    expect(noitesEntre("2026-12-10", "2026-12-10")).toBe(0);
  });
  it("lista as noites ocupadas (a saída não conta)", () => {
    expect(listarNoites("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
  });
  it("dia da semana: 0 = domingo", () => {
    expect(diaDaSemana("2026-12-06")).toBe(0);
    expect(diaDaSemana("2026-12-07")).toBe(1);
  });
  it("dias do mês, com fevereiro bissexto", () => {
    expect(diasDoMes(2026, 12)).toBe(31);
    expect(diasDoMes(2026, 2)).toBe(28);
    expect(diasDoMes(2028, 2)).toBe(29);
  });
});

describe("mesDe", () => {
  it("lê AAAA-MM e rejeita o resto", () => {
    expect(mesDe("2026-12")).toEqual({ ano: 2026, mes: 12 });
    expect(mesDe("2026-13")).toBeNull();
    expect(mesDe("lixo")).toBeNull();
    expect(mesDe(undefined)).toBeNull();
  });
});

describe("hojeEm", () => {
  it("usa o fuso configurado para decidir o dia", () => {
    const agora = new Date("2026-12-07T01:30:00Z"); // ainda é dia 6 em São Paulo
    expect(hojeEm("America/Sao_Paulo", agora)).toBe("2026-12-06");
    expect(hojeEm("UTC", agora)).toBe("2026-12-07");
  });
});
