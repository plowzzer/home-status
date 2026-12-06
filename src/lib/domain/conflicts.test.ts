import { describe, expect, it } from "vitest";
import { findConflict, overlaps, validateRange, type Occupancy } from "./conflicts";

const reservation = (id: number, checkIn: string, checkOut: string, cancelled = false): Occupancy => ({ id, type: "reservation", checkIn, checkOut, cancelled });
const block = (id: number, checkIn: string, checkOut: string): Occupancy => ({ id, type: "block", checkIn, checkOut });

describe("sobrepoe (intervalo meio aberto)", () => {
  it("saída e entrada no mesmo dia não conflitam", () => {
    expect(overlaps({ checkIn: "2026-12-10", checkOut: "2026-12-12" }, { checkIn: "2026-12-12", checkOut: "2026-12-14" })).toBe(false);
    expect(overlaps({ checkIn: "2026-12-12", checkOut: "2026-12-14" }, { checkIn: "2026-12-10", checkOut: "2026-12-12" })).toBe(false);
  });
  it("uma noite em comum conflita", () => {
    expect(overlaps({ checkIn: "2026-12-10", checkOut: "2026-12-13" }, { checkIn: "2026-12-12", checkOut: "2026-12-14" })).toBe(true);
  });
  it("um período dentro do outro conflita", () => {
    expect(overlaps({ checkIn: "2026-12-01", checkOut: "2026-12-31" }, { checkIn: "2026-12-10", checkOut: "2026-12-11" })).toBe(true);
  });
  it("reserva que cruza o mês conflita nos dois lados", () => {
    const long = { checkIn: "2026-12-28", checkOut: "2027-01-03" };
    expect(overlaps(long, { checkIn: "2026-12-31", checkOut: "2027-01-01" })).toBe(true);
    expect(overlaps(long, { checkIn: "2027-01-03", checkOut: "2027-01-05" })).toBe(false);
  });
});

describe("validarFaixa", () => {
  it("exige datas reais e saída depois da entrada", () => {
    expect(validateRange({ checkIn: "2026-12-10", checkOut: "2026-12-12" })).toBeNull();
    expect(validateRange({ checkIn: "2026-12-12", checkOut: "2026-12-12" })).toMatch(/depois/);
    expect(validateRange({ checkIn: "2026-12-14", checkOut: "2026-12-12" })).toMatch(/depois/);
    expect(validateRange({ checkIn: "2026-02-30", checkOut: "2026-03-02" })).toMatch(/data/i);
  });
});

describe("acharConflito", () => {
  const existing = [reservation(1, "2026-12-10", "2026-12-15"), block(2, "2026-12-20", "2026-12-22")];

  it("nova reserva sobre reserva confirmada conflita", () => {
    expect(findConflict({ type: "reservation", checkIn: "2026-12-14", checkOut: "2026-12-16" }, existing)).toEqual(existing[0]);
  });
  it("nova reserva colada na saída de outra é livre", () => {
    expect(findConflict({ type: "reservation", checkIn: "2026-12-15", checkOut: "2026-12-18" }, existing)).toBeNull();
  });
  it("nova reserva sobre um bloqueio conflita", () => {
    expect(findConflict({ type: "reservation", checkIn: "2026-12-21", checkOut: "2026-12-23" }, existing)).toEqual(existing[1]);
  });
  it("bloqueio sobre reserva existente conflita", () => {
    expect(findConflict({ type: "block", checkIn: "2026-12-12", checkOut: "2026-12-13" }, existing)).toEqual(existing[0]);
  });
  it("bloqueios podem se sobrepor entre si", () => {
    expect(findConflict({ type: "block", checkIn: "2026-12-19", checkOut: "2026-12-21" }, existing)).toBeNull();
  });
  it("reserva cancelada libera as datas", () => {
    const withCancelled = [reservation(1, "2026-12-10", "2026-12-15", true)];
    expect(findConflict({ type: "reservation", checkIn: "2026-12-10", checkOut: "2026-12-15" }, withCancelled)).toBeNull();
  });
  it("ao editar, ignora a própria reserva", () => {
    expect(findConflict({ type: "reservation", checkIn: "2026-12-11", checkOut: "2026-12-16" }, existing, { type: "reservation", id: 1 })).toBeNull();
  });
});
