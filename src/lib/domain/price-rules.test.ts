import { describe, expect, it } from "vitest";
import { MAX_NIGHT_PRICE_CENTS } from "./money";
import { activeRules, describeRule, endDate, parseRuleValue, previewRuleText, findWeekdayConflict, maskToWeekdays, parsePercent, parseWeekdayValues, ruleNightPrice, validateRuleValue, weekdaysToMask, type RuleVersion } from "./price-rules";

const SAT = 6;
const FRI = 5;
const SUN = 0;

let nextId = 1;
const version = (ruleId: number, effectiveFrom: string, weekdays: number[], kind: "percent" | "fixed", value: number, ended = false): RuleVersion => ({
  id: nextId++,
  ruleId,
  effectiveFrom,
  ended,
  weekdays,
  kind,
  value,
});

describe("ruleNightPrice", () => {
  it("porcentagem sobre o preço-base, ao centavo mais próximo", () => {
    expect(ruleNightPrice({ kind: "percent", value: 2 }, 16900)).toBe(17238); // R$ 169 +2% = R$ 172,38
    expect(ruleNightPrice({ kind: "percent", value: -10 }, 30000)).toBe(27000);
    expect(ruleNightPrice({ kind: "percent", value: 15 }, 10003)).toBe(11503); // 11503,45 → 11503
  });

  it("preço fixo vale o próprio valor", () => {
    expect(ruleNightPrice({ kind: "fixed", value: 40000 }, 30000)).toBe(40000);
  });

  it("nunca sai menor que um centavo", () => {
    expect(ruleNightPrice({ kind: "percent", value: -90 }, 1)).toBe(1);
  });
});

describe("parseWeekdayValues", () => {
  it("lê os dias marcados e ignora vazio e lixo, em vez de virar domingo", () => {
    expect(parseWeekdayValues(["5", "6"])).toEqual([5, 6]);
    expect(parseWeekdayValues(["", "  ", "x", "7", "-1", "2.5", "0"])).toEqual([0]);
    expect(parseWeekdayValues([])).toEqual([]);
  });
});

describe("validateRuleValue", () => {
  it("recusa preço fixo acima do limite", () => {
    expect(validateRuleValue("fixed", MAX_NIGHT_PRICE_CENTS)).toBeNull();
    const message = "O preço fixo não pode passar de R$ 1.000.000,00.";
    expect(validateRuleValue("fixed", MAX_NIGHT_PRICE_CENTS + 1)?.replace(/\u00a0/g, " ")).toBe(message);
    expect(validateRuleValue("fixed", 1e22)?.replace(/\u00a0/g, " ")).toBe(message);
  });

  it("aceita porcentagem inteira de -90 a 500, menos zero", () => {
    expect(validateRuleValue("percent", 10)).toBeNull();
    expect(validateRuleValue("percent", -90)).toBeNull();
    expect(validateRuleValue("percent", 500)).toBeNull();
    expect(validateRuleValue("percent", 0)).toMatch(/zero/);
    expect(validateRuleValue("percent", -91)).not.toBeNull();
    expect(validateRuleValue("percent", 501)).not.toBeNull();
    expect(validateRuleValue("percent", 2.5)).not.toBeNull();
  });

  it("preço fixo precisa ser maior que zero e inteiro em centavos", () => {
    expect(validateRuleValue("fixed", 40000)).toBeNull();
    expect(validateRuleValue("fixed", 0)).not.toBeNull();
    expect(validateRuleValue("fixed", 100.5)).not.toBeNull();
  });
});

describe("parsePercent", () => {
  it("lê inteiros com sinal e símbolo", () => {
    expect(parsePercent("10")).toBe(10);
    expect(parsePercent("+10%")).toBe(10);
    expect(parsePercent("-5 %")).toBe(-5);
    expect(parsePercent("−5")).toBe(-5); // sinal de menos tipográfico
  });

  it("recusa o que não é inteiro", () => {
    expect(parsePercent("")).toBeNull();
    expect(parsePercent("2,5")).toBeNull();
    expect(parsePercent("abc")).toBeNull();
  });
});

describe("activeRules", () => {
  it("vale a versão mais recente com vigência até a data", () => {
    const v1 = version(1, "2026-12-01", [FRI, SAT], "percent", 10);
    const v2 = version(1, "2026-12-20", [FRI, SAT], "percent", 15);
    expect(activeRules([v1, v2], "2026-12-19")).toEqual([{ ruleId: 1, weekdays: [FRI, SAT], kind: "percent", value: 10 }]);
    expect(activeRules([v1, v2], "2026-12-20")[0].value).toBe(15);
    expect(activeRules([v2, v1], "2026-12-25")[0].value).toBe(15);
  });

  it("regra ainda não vigente não vale", () => {
    expect(activeRules([version(1, "2027-03-01", [SAT], "percent", 20)], "2026-12-06")).toEqual([]);
  });

  it("regra removida deixa de valer a partir da data", () => {
    const v1 = version(1, "2026-12-01", [SAT], "percent", 10);
    const end = version(1, "2026-12-24", [SAT], "percent", 10, true);
    expect(activeRules([v1, end], "2026-12-23")).toHaveLength(1);
    expect(activeRules([v1, end], "2026-12-24")).toEqual([]);
  });

  it("remover é definitivo: uma mudança agendada para depois da remoção nunca volta a valer", () => {
    const v1 = version(1, "2026-12-01", [SAT], "percent", 10);
    const end = version(1, "2026-12-10", [SAT], "percent", 10, true);
    const later = version(1, "2026-12-18", [SAT], "percent", 30);
    expect(activeRules([v1, end, later], "2026-12-09")[0].value).toBe(10);
    expect(activeRules([v1, end, later], "2026-12-10")).toEqual([]);
    expect(activeRules([v1, end, later], "2026-12-20")).toEqual([]);
  });

  it("duas versões no mesmo dia: a criada por último vence", () => {
    const a = version(1, "2026-12-20", [SAT], "percent", 10);
    const b = version(1, "2026-12-20", [SAT], "percent", 30);
    expect(activeRules([a, b], "2026-12-20")[0].value).toBe(30);
    expect(activeRules([b, a], "2026-12-20")[0].value).toBe(30);
  });

  it("várias regras ao mesmo tempo", () => {
    const rules = activeRules([version(1, "2026-12-01", [FRI, SAT], "percent", 10), version(2, "2026-12-01", [SUN], "percent", -5)], "2026-12-06");
    expect(rules.map((r) => r.ruleId).sort()).toEqual([1, 2]);
  });
});

describe("findWeekdayConflict", () => {
  const weekend = () => version(1, "2026-12-01", [FRI, SAT], "percent", 10);

  it("recusa um dia da semana que já está em outra regra vigente", () => {
    const candidate = version(2, "2026-12-10", [SAT, SUN], "percent", 5);
    expect(findWeekdayConflict([weekend()], candidate)).toBe("Sábado já tem uma regra.");
  });

  it("aceita dias que não se repetem", () => {
    expect(findWeekdayConflict([weekend()], version(2, "2026-12-10", [SUN], "percent", -5))).toBeNull();
  });

  it("alterar a própria regra não conflita consigo mesma", () => {
    expect(findWeekdayConflict([weekend()], version(1, "2026-12-20", [FRI, SAT, SUN], "percent", 12))).toBeNull();
  });

  it("recusa quando alargar a regra bate numa regra de outro dia agendada para depois", () => {
    const sundayLater = version(2, "2027-02-01", [SUN], "percent", -5);
    // a regra 2 pega o domingo a partir de 2027-02-01; alargar a regra 1 para incluir domingo em 2027-03-01 colide com ela
    const widen = version(1, "2027-03-01", [FRI, SAT, SUN], "percent", 10);
    expect(findWeekdayConflict([weekend(), sundayLater], widen)).toBe("Domingo já tem uma regra.");
  });

  it("a regra removida libera os dias dali em diante", () => {
    const old = version(1, "2026-12-01", [SAT], "percent", 10);
    const end = version(1, "2026-12-20", [SAT], "percent", 10, true);
    expect(findWeekdayConflict([old, end], version(2, "2026-12-20", [SAT], "percent", 5))).toBeNull();
    expect(findWeekdayConflict([old, end], version(2, "2026-12-19", [SAT], "percent", 5))).toBe("Sábado já tem uma regra.");
  });

  it("uma regra nova agendada para antes de outra futura que usa o mesmo dia conflita", () => {
    const future = version(1, "2027-01-10", [SAT], "percent", 10);
    expect(findWeekdayConflict([future], version(2, "2026-12-10", [SAT], "percent", 5))).toBe("Sábado já tem uma regra.");
  });

  it("uma mudança que nunca vai valer (depois da remoção) não conflita", () => {
    const old = version(1, "2026-12-01", [SAT], "percent", 10);
    const end = version(1, "2026-12-10", [SAT], "percent", 10, true);
    const dead = version(1, "2026-12-18", [SAT], "percent", 30);
    expect(findWeekdayConflict([old, end, dead], version(2, "2026-12-12", [SAT], "percent", 5))).toBeNull();
  });

  it("remover nunca conflita", () => {
    expect(findWeekdayConflict([weekend()], version(1, "2026-12-20", [FRI, SAT], "percent", 10, true))).toBeNull();
  });
});

describe("endDate", () => {
  it("é a data em que a regra deixa de valer, ou null", () => {
    expect(endDate([version(1, "2026-12-01", [SAT], "percent", 10)])).toBeNull();
    expect(endDate([version(1, "2026-12-01", [SAT], "percent", 10), version(1, "2026-12-20", [SAT], "percent", 10, true), version(1, "2026-12-10", [SAT], "percent", 10, true)])).toBe("2026-12-10");
  });
});

describe("describeRule", () => {
  it("descreve dias e valor", () => {
    expect(describeRule({ weekdays: [SAT, FRI], kind: "percent", value: 10 })).toBe("sex e sáb · +10%");
    expect(describeRule({ weekdays: [SUN], kind: "percent", value: -5 })).toBe("dom · −5%");
    expect(describeRule({ weekdays: [FRI, SAT, SUN], kind: "fixed", value: 40000 }).replace(/\u00a0/g, " ")).toBe("dom, sex e sáb · R$ 400,00");
    expect(describeRule({ weekdays: [0, 1, 2, 3, 4, 5, 6], kind: "percent", value: 3 })).toBe("todos os dias · +3%");
  });
});

describe("máscara dos dias da semana", () => {
  it("vai e volta, em ordem", () => {
    expect(maskToWeekdays(weekdaysToMask([6, 5]))).toEqual([5, 6]);
    expect(weekdaysToMask([0])).toBe(1);
    expect(weekdaysToMask([0, 6])).toBe(65);
    expect(maskToWeekdays(0)).toEqual([]);
    expect(maskToWeekdays(127)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});

describe("parseRuleValue", () => {
  it("porcentagem lê inteiro com sinal; preço fixo lê dinheiro em centavos", () => {
    expect(parseRuleValue("percent", "+10%")).toBe(10);
    expect(parseRuleValue("percent", "2,5")).toBeNull();
    expect(parseRuleValue("fixed", "400,00")).toBe(40000);
    expect(parseRuleValue("fixed", "R$ 1.234,56")).toBe(123456);
    expect(parseRuleValue("fixed", "abc")).toBeNull();
  });
});

describe("previewRuleText", () => {
  const nbsp = (t: string | null) => t?.replace(/ /g, " ");
  it("mostra o preço da noite para os dias, como o Airbnb faz", () => {
    expect(nbsp(previewRuleText({ weekdays: [6, 5], kind: "percent", value: 2 }, 16900))).toBe("R$ 172,38 para sextas e sábados");
    expect(nbsp(previewRuleText({ weekdays: [0], kind: "fixed", value: 25000 }, 16900))).toBe("R$ 250,00 para domingos");
    expect(nbsp(previewRuleText({ weekdays: [0, 1, 2, 3, 4, 5, 6], kind: "percent", value: -10 }, 30000))).toBe("R$ 270,00 para todos os dias");
  });

  it("sem dias ou com valor inválido não mostra nada", () => {
    expect(previewRuleText({ weekdays: [], kind: "percent", value: 10 }, 30000)).toBeNull();
    expect(previewRuleText({ weekdays: [5], kind: "percent", value: 0 }, 30000)).toBeNull();
    expect(previewRuleText({ weekdays: [5], kind: "percent", value: 10 }, 0)).toBeNull();
  });
});
