import { describe, expect, it } from "vitest";
import { ACTIONS, ROLES, POLICIES, RESOURCES, can, visibleResources } from "./policies";

// A matriz esperada é escrita à mão aqui, de propósito: mudar uma permissão exige mudar este teste.
// "r" = só ler, "rw" = ler e escrever, "" = nada.
const EXPECTED: Record<string, [owner: string, manager: string, staff: string]> = {
  dashboard: ["r", "r", "r"],
  calendar: ["rw", "rw", "r"],
  reservation: ["rw", "rw", "r"],
  reservation_amounts: ["rw", "rw", ""],
  prices: ["rw", "rw", ""],
  property: ["rw", "r", "r"],
  customer_name: ["rw", "rw", "r"],
  guest_list: ["rw", "rw", "r"],
  customer: ["rw", "rw", ""],
  cancellation: ["rw", "rw", ""],
  note: ["rw", "rw", ""],
  message: ["rw", "rw", ""],
  pipeline: ["rw", "rw", ""],
  pipeline_setup: ["rw", "", ""],
  ical: ["rw", "rw", ""],
  feedback: ["rw", "rw", ""],
  items: ["rw", "rw", "rw"],
  item_purchase: ["r", "r", ""],
  finance: ["rw", "", ""],
  users: ["rw", "", ""],
  settings: ["rw", "", ""],
};

describe("matriz de papéis", () => {
  it("cobre exatamente os recursos esperados", () => {
    expect([...RESOURCES].sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  for (const [resource, [owner, manager, staff]] of Object.entries(EXPECTED)) {
    const byRole = { owner, manager, staff } as const;
    for (const role of ROLES) {
      it(`${role} em ${resource}: "${byRole[role]}"`, () => {
        const flag = byRole[role];
        expect(can(role, resource as never, "read")).toBe(flag.includes("r"));
        expect(can(role, resource as never, "write")).toBe(flag.includes("w"));
      });
    }
  }

  it("escrever sempre implica ler", () => {
    for (const role of ROLES) for (const r of RESOURCES) {
      if (can(role, r, "write")) expect(can(role, r, "read")).toBe(true);
    }
  });

  it("Equipe nunca alcança valores, contato de cliente, financeiro nem usuários", () => {
    for (const r of ["reservation_amounts", "prices", "customer", "finance", "users", "item_purchase"] as const) {
      for (const a of ACTIONS) expect(can("staff", r, a)).toBe(false);
    }
  });

  it("Gestor nunca alcança financeiro nem usuários", () => {
    for (const r of ["finance", "users"] as const) {
      for (const a of ACTIONS) expect(can("manager", r, a)).toBe(false);
    }
  });

  it("o Dono lê tudo", () => {
    for (const r of RESOURCES) expect(can("owner", r, "read")).toBe(true);
  });

  it("papel ou recurso desconhecido não tem acesso (falha fechada)", () => {
    expect(can("visitante" as never, "dashboard", "read")).toBe(false);
    expect(can("owner", "inexistente" as never, "read")).toBe(false);
  });

  it("lista os recursos visíveis por papel", () => {
    expect(visibleResources("staff")).not.toContain("finance");
    expect(visibleResources("owner")).toContain("finance");
  });

  it("a tabela de políticas é a única fonte (sem papéis fora dela)", () => {
    expect(Object.keys(POLICIES).sort()).toEqual([...RESOURCES].sort());
  });
});
