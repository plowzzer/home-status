import { describe, expect, it } from "vitest";
import { acharConflito, sobrepoe, validarFaixa, type Ocupacao } from "./conflitos";

const reserva = (id: number, entrada: string, saida: string, cancelada = false): Ocupacao => ({ id, tipo: "reserva", entrada, saida, cancelada });
const bloqueio = (id: number, entrada: string, saida: string): Ocupacao => ({ id, tipo: "bloqueio", entrada, saida });

describe("sobrepoe (intervalo meio aberto)", () => {
  it("saída e entrada no mesmo dia não conflitam", () => {
    expect(sobrepoe({ entrada: "2026-12-10", saida: "2026-12-12" }, { entrada: "2026-12-12", saida: "2026-12-14" })).toBe(false);
    expect(sobrepoe({ entrada: "2026-12-12", saida: "2026-12-14" }, { entrada: "2026-12-10", saida: "2026-12-12" })).toBe(false);
  });
  it("uma noite em comum conflita", () => {
    expect(sobrepoe({ entrada: "2026-12-10", saida: "2026-12-13" }, { entrada: "2026-12-12", saida: "2026-12-14" })).toBe(true);
  });
  it("um período dentro do outro conflita", () => {
    expect(sobrepoe({ entrada: "2026-12-01", saida: "2026-12-31" }, { entrada: "2026-12-10", saida: "2026-12-11" })).toBe(true);
  });
  it("reserva que cruza o mês conflita nos dois lados", () => {
    const longa = { entrada: "2026-12-28", saida: "2027-01-03" };
    expect(sobrepoe(longa, { entrada: "2026-12-31", saida: "2027-01-01" })).toBe(true);
    expect(sobrepoe(longa, { entrada: "2027-01-03", saida: "2027-01-05" })).toBe(false);
  });
});

describe("validarFaixa", () => {
  it("exige datas reais e saída depois da entrada", () => {
    expect(validarFaixa({ entrada: "2026-12-10", saida: "2026-12-12" })).toBeNull();
    expect(validarFaixa({ entrada: "2026-12-12", saida: "2026-12-12" })).toMatch(/depois/);
    expect(validarFaixa({ entrada: "2026-12-14", saida: "2026-12-12" })).toMatch(/depois/);
    expect(validarFaixa({ entrada: "2026-02-30", saida: "2026-03-02" })).toMatch(/data/i);
  });
});

describe("acharConflito", () => {
  const existentes = [reserva(1, "2026-12-10", "2026-12-15"), bloqueio(2, "2026-12-20", "2026-12-22")];

  it("nova reserva sobre reserva confirmada conflita", () => {
    expect(acharConflito({ tipo: "reserva", entrada: "2026-12-14", saida: "2026-12-16" }, existentes)).toEqual(existentes[0]);
  });
  it("nova reserva colada na saída de outra é livre", () => {
    expect(acharConflito({ tipo: "reserva", entrada: "2026-12-15", saida: "2026-12-18" }, existentes)).toBeNull();
  });
  it("nova reserva sobre um bloqueio conflita", () => {
    expect(acharConflito({ tipo: "reserva", entrada: "2026-12-21", saida: "2026-12-23" }, existentes)).toEqual(existentes[1]);
  });
  it("bloqueio sobre reserva existente conflita", () => {
    expect(acharConflito({ tipo: "bloqueio", entrada: "2026-12-12", saida: "2026-12-13" }, existentes)).toEqual(existentes[0]);
  });
  it("bloqueios podem se sobrepor entre si", () => {
    expect(acharConflito({ tipo: "bloqueio", entrada: "2026-12-19", saida: "2026-12-21" }, existentes)).toBeNull();
  });
  it("reserva cancelada libera as datas", () => {
    const comCancelada = [reserva(1, "2026-12-10", "2026-12-15", true)];
    expect(acharConflito({ tipo: "reserva", entrada: "2026-12-10", saida: "2026-12-15" }, comCancelada)).toBeNull();
  });
  it("ao editar, ignora a própria reserva", () => {
    expect(acharConflito({ tipo: "reserva", entrada: "2026-12-11", saida: "2026-12-16" }, existentes, { tipo: "reserva", id: 1 })).toBeNull();
  });
});
