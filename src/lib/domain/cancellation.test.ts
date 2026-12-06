import { describe, expect, it } from "vitest";
import { validateCancellation } from "./cancellation";

const base = { cancelledBy: "guest", date: "2026-12-06", retainedAmountCents: 0 };

describe("validarDesistencia", () => {
  it("aceita cada tipo de desistente, com ou sem valor retido", () => {
    for (const who of ["guest", "host", "platform"]) {
      expect(validateCancellation({ ...base, cancelledBy: who }, 100000)).toBeNull();
    }
    expect(validateCancellation({ ...base, retainedAmountCents: 30000 }, 100000)).toBeNull();
  });

  it("aceita reter o valor bruto inteiro", () => {
    expect(validateCancellation({ ...base, retainedAmountCents: 100000 }, 100000)).toBeNull();
  });

  it("recusa quem desconhecido", () => {
    expect(validateCancellation({ ...base, cancelledBy: "vizinho" }, 100000)).toMatch(/quem desistiu/i);
    expect(validateCancellation({ ...base, cancelledBy: "" }, 100000)).toMatch(/quem desistiu/i);
  });

  it("recusa data inválida", () => {
    expect(validateCancellation({ ...base, date: "2026-02-30" }, 100000)).toMatch(/data/i);
    expect(validateCancellation({ ...base, date: "" }, 100000)).toMatch(/data/i);
  });

  it("recusa valor retido negativo, quebrado ou maior que o bruto", () => {
    expect(validateCancellation({ ...base, retainedAmountCents: -1 }, 100000)).toMatch(/válido/i);
    expect(validateCancellation({ ...base, retainedAmountCents: 10.5 }, 100000)).toMatch(/válido/i);
    expect(validateCancellation({ ...base, retainedAmountCents: 100001 }, 100000)).toMatch(/maior/i);
  });
});
