import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newScenario, ok, type Scenario } from "@/lib/testing/helpers";
import { rulesInEffect } from "./rules";
import * as s from "./service";

let c: Scenario;
const now = new Date("2026-12-06T15:00:00Z"); // domingo 6/12, meio-dia em São Paulo
const later = new Date("2027-01-10T15:00:00Z");

const input = (over: Partial<s.RuleInput> = {}): s.RuleInput => ({ weekdays: [5, 6], kind: "percent", value: 10, effectiveFrom: "2026-12-06", ...over });

beforeEach(() => {
  vi.stubEnv("TZ", "America/Sao_Paulo"); // `todayOf` lê o fuso do ambiente
  c = newScenario();
});

afterEach(() => vi.unstubAllEnvs());

describe("criar regra", () => {
  it("Dono e Gestor criam; Equipe não", () => {
    ok(s.createPriceRule(c.db, c.owner, c.houseId, input(), now));
    ok(s.createPriceRule(c.db, c.manager, c.houseId, input({ weekdays: [0] }), now));
    expect(s.createPriceRule(c.db, c.staff, c.houseId, input({ weekdays: [1] }), now)).toMatchObject({ ok: false, reason: "no_permission" });
  });

  it("recusa imóvel que não existe", () => {
    expect(s.createPriceRule(c.db, c.owner, 999, input(), now)).toMatchObject({ ok: false, reason: "not_found" });
  });

  it("aceita hoje e o futuro, nunca o passado", () => {
    ok(s.createPriceRule(c.db, c.owner, c.houseId, input({ effectiveFrom: "2026-12-06" }), now));
    ok(s.createPriceRule(c.db, c.owner, c.houseId, input({ weekdays: [0], effectiveFrom: "2027-03-01" }), now));
    expect(s.createPriceRule(c.db, c.owner, c.apartmentId, input({ effectiveFrom: "2026-12-05" }), now)).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.createPriceRule(c.db, c.owner, c.apartmentId, input({ effectiveFrom: "amanhã" }), now)).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("valida dias e valor", () => {
    const bad = (over: Partial<s.RuleInput>) => s.createPriceRule(c.db, c.owner, c.houseId, input(over), now);
    expect(bad({ weekdays: [] })).toMatchObject({ ok: false, reason: "invalid" });
    expect(bad({ weekdays: [7] })).toMatchObject({ ok: false, reason: "invalid" });
    expect(bad({ value: 0 })).toMatchObject({ ok: false, reason: "invalid" });
    expect(bad({ value: 501 })).toMatchObject({ ok: false, reason: "invalid" });
    expect(bad({ kind: "fixed", value: 0 })).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("recusa um dia da semana que já está em outra regra", () => {
    ok(s.createPriceRule(c.db, c.owner, c.houseId, input(), now));
    const r = s.createPriceRule(c.db, c.owner, c.houseId, input({ weekdays: [6, 0], value: 5 }), now);
    expect(r).toMatchObject({ ok: false, reason: "conflict", message: "Sábado já tem uma regra." });
  });

  it("o mesmo dia pode estar em regras de imóveis diferentes", () => {
    ok(s.createPriceRule(c.db, c.owner, c.houseId, input(), now));
    ok(s.createPriceRule(c.db, c.owner, c.apartmentId, input(), now));
  });
});

describe("alterar e remover", () => {
  it("alterar guarda nova versão e o valor antigo vale até a data", () => {
    const { id } = ok(s.createPriceRule(c.db, c.owner, c.houseId, input(), now));
    ok(s.changePriceRule(c.db, c.owner, id, input({ value: 15, effectiveFrom: "2026-12-20" }), now));
    const [rule] = ok(s.listPriceRules(c.db, c.owner, c.houseId, now)).rules;
    expect(rule.current).toMatchObject({ kind: "percent", value: 10, weekdays: [5, 6] });
    expect(rule.scheduled).toEqual([{ effectiveFrom: "2026-12-20", ended: false, weekdays: [5, 6], kind: "percent", value: 15 }]);
    const [after] = ok(s.listPriceRules(c.db, c.owner, c.houseId, new Date("2026-12-21T15:00:00Z"))).rules;
    expect(after.current?.value).toBe(15);
    expect(after.scheduled).toEqual([]);
  });

  it("alterar os dias também é uma versão, e conflito com outra regra é recusado", () => {
    const { id } = ok(s.createPriceRule(c.db, c.owner, c.houseId, input(), now));
    ok(s.createPriceRule(c.db, c.owner, c.houseId, input({ weekdays: [0], value: -5 }), now));
    expect(s.changePriceRule(c.db, c.owner, id, input({ weekdays: [5, 6, 0], effectiveFrom: "2026-12-20" }), now)).toMatchObject({
      ok: false,
      reason: "conflict",
      message: "Domingo já tem uma regra.",
    });
    ok(s.changePriceRule(c.db, c.owner, id, input({ weekdays: [4, 5, 6], effectiveFrom: "2026-12-20" }), now));
  });

  it("alterar regra inexistente ou sem permissão falha", () => {
    expect(s.changePriceRule(c.db, c.owner, 999, input(), now)).toMatchObject({ ok: false, reason: "not_found" });
    const { id } = ok(s.createPriceRule(c.db, c.owner, c.houseId, input(), now));
    expect(s.changePriceRule(c.db, c.staff, id, input({ value: 20 }), now)).toMatchObject({ ok: false, reason: "no_permission" });
    expect(s.changePriceRule(c.db, c.owner, id, input({ effectiveFrom: "2026-12-01" }), now)).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("remover com data: continua valendo até lá, depois some da lista", () => {
    const { id } = ok(s.createPriceRule(c.db, c.owner, c.houseId, input(), now));
    ok(s.endPriceRule(c.db, c.owner, id, "2026-12-24", now));
    const [rule] = ok(s.listPriceRules(c.db, c.owner, c.houseId, now)).rules;
    expect(rule.current?.value).toBe(10);
    expect(rule.scheduled).toMatchObject([{ effectiveFrom: "2026-12-24", ended: true }]);
    expect(ok(s.listPriceRules(c.db, c.owner, c.houseId, later)).rules).toEqual([]);
  });

  it("remover libera os dias para outra regra a partir da data", () => {
    const { id } = ok(s.createPriceRule(c.db, c.owner, c.houseId, input(), now));
    ok(s.endPriceRule(c.db, c.owner, id, "2026-12-20", now));
    ok(s.createPriceRule(c.db, c.owner, c.houseId, input({ value: 3, effectiveFrom: "2026-12-20" }), now));
    expect(s.createPriceRule(c.db, c.owner, c.houseId, input({ value: 3, effectiveFrom: "2026-12-19" }), now)).toMatchObject({ ok: false, reason: "conflict" });
  });

  it("remover antes de uma mudança agendada a torna morta: ela não aparece nem volta a valer", () => {
    const { id } = ok(s.createPriceRule(c.db, c.owner, c.houseId, input(), now));
    ok(s.changePriceRule(c.db, c.owner, id, input({ value: 20, effectiveFrom: "2026-12-18" }), now));
    ok(s.endPriceRule(c.db, c.owner, id, "2026-12-10", now));
    const [rule] = ok(s.listPriceRules(c.db, c.owner, c.houseId, now)).rules;
    expect(rule.scheduled).toMatchObject([{ effectiveFrom: "2026-12-10", ended: true }]);
    expect(rulesInEffect(c.db, c.houseId, "2026-12-20")).toEqual([]);
  });

  it("não altera uma regra para depois do dia em que ela deixa de valer, nem remove duas vezes", () => {
    const { id } = ok(s.createPriceRule(c.db, c.owner, c.houseId, input(), now));
    ok(s.endPriceRule(c.db, c.owner, id, "2026-12-24", now));
    expect(s.changePriceRule(c.db, c.owner, id, input({ value: 20, effectiveFrom: "2026-12-24" }), now)).toMatchObject({ ok: false, reason: "invalid", message: expect.stringContaining("24/12/2026") });
    ok(s.changePriceRule(c.db, c.owner, id, input({ value: 20, effectiveFrom: "2026-12-23" }), now));
    expect(s.endPriceRule(c.db, c.owner, id, "2026-12-30", now)).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("uma regra já removida não se altera nem se remove de novo", () => {
    const { id } = ok(s.createPriceRule(c.db, c.owner, c.houseId, input(), now));
    ok(s.endPriceRule(c.db, c.owner, id, "2026-12-06", now));
    expect(s.changePriceRule(c.db, c.owner, id, input({ value: 20 }), now)).toMatchObject({ ok: false, reason: "not_found" });
    expect(s.endPriceRule(c.db, c.owner, id, "2026-12-30", now)).toMatchObject({ ok: false, reason: "not_found" });
  });
});

describe("listar", () => {
  it("só quem vê preços lista, e só do imóvel pedido", () => {
    ok(s.createPriceRule(c.db, c.owner, c.houseId, input(), now));
    expect(s.listPriceRules(c.db, c.staff, c.houseId, now)).toMatchObject({ ok: false, reason: "no_permission" });
    expect(ok(s.listPriceRules(c.db, c.manager, c.apartmentId, now)).rules).toEqual([]);
    expect(ok(s.listPriceRules(c.db, c.manager, c.houseId, now)).rules).toHaveLength(1);
  });

  it("uma regra agendada para o futuro aparece sem versão atual", () => {
    ok(s.createPriceRule(c.db, c.owner, c.houseId, input({ effectiveFrom: "2027-03-01" }), now));
    const [rule] = ok(s.listPriceRules(c.db, c.owner, c.houseId, now)).rules;
    expect(rule.current).toBeNull();
    expect(rule.scheduled).toHaveLength(1);
  });
});

describe("mudanças agendadas para o mesmo dia", () => {
  it("mostra só a última, que é a que vai valer", () => {
    const { id } = ok(s.createPriceRule(c.db, c.owner, c.houseId, input(), now));
    ok(s.changePriceRule(c.db, c.owner, id, input({ value: 15, effectiveFrom: "2026-12-20" }), now));
    ok(s.changePriceRule(c.db, c.owner, id, input({ value: 20, effectiveFrom: "2026-12-20" }), now));
    const [rule] = ok(s.listPriceRules(c.db, c.owner, c.houseId, now)).rules;
    expect(rule.scheduled.map((v) => [v.effectiveFrom, v.value])).toEqual([["2026-12-20", 20]]);
  });
});

describe("regras vigentes para o preço", () => {
  it("devolve só as vigentes na data", () => {
    const { id } = ok(s.createPriceRule(c.db, c.owner, c.houseId, input(), now));
    ok(s.changePriceRule(c.db, c.owner, id, input({ value: 15, effectiveFrom: "2026-12-20" }), now));
    expect(rulesInEffect(c.db, c.houseId, "2026-12-19").map((r) => r.value)).toEqual([10]);
    expect(rulesInEffect(c.db, c.houseId, "2026-12-20").map((r) => r.value)).toEqual([15]);
    expect(rulesInEffect(c.db, c.apartmentId, "2026-12-20")).toEqual([]);
  });
});
