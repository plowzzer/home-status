import { describe, expect, it } from "vitest";
import { ACOES, PAPEIS, POLITICAS, RECURSOS, pode, recursosVisiveis } from "./politicas";

// A matriz esperada é escrita à mão aqui, de propósito: mudar uma permissão exige mudar este teste.
// "r" = só ler, "rw" = ler e escrever, "" = nada.
const ESPERADO: Record<string, [dono: string, gestor: string, equipe: string]> = {
  painel: ["r", "r", "r"],
  calendario: ["rw", "rw", "r"],
  reserva: ["rw", "rw", "r"],
  reserva_valores: ["rw", "rw", ""],
  precos: ["rw", "rw", ""],
  imovel: ["rw", "r", "r"],
  cliente_nome: ["rw", "rw", "r"],
  cliente: ["rw", "rw", ""],
  desistencia: ["rw", "rw", ""],
  anotacao: ["rw", "rw", ""],
  mensagem: ["rw", "rw", ""],
  ical: ["rw", "rw", ""],
  feedback: ["rw", "rw", ""],
  itens: ["rw", "rw", "rw"],
  itens_compra: ["r", "r", ""],
  financeiro: ["rw", "", ""],
  usuarios: ["rw", "", ""],
  configuracao: ["rw", "", ""],
};

describe("matriz de papéis", () => {
  it("cobre exatamente os recursos esperados", () => {
    expect([...RECURSOS].sort()).toEqual(Object.keys(ESPERADO).sort());
  });

  for (const [recurso, [dono, gestor, equipe]] of Object.entries(ESPERADO)) {
    const porPapel = { dono, gestor, equipe } as const;
    for (const papel of PAPEIS) {
      it(`${papel} em ${recurso}: "${porPapel[papel]}"`, () => {
        const marca = porPapel[papel];
        expect(pode(papel, recurso as never, "ler")).toBe(marca.includes("r"));
        expect(pode(papel, recurso as never, "escrever")).toBe(marca.includes("w"));
      });
    }
  }

  it("escrever sempre implica ler", () => {
    for (const papel of PAPEIS) for (const r of RECURSOS) {
      if (pode(papel, r, "escrever")) expect(pode(papel, r, "ler")).toBe(true);
    }
  });

  it("Equipe nunca alcança valores, contato de cliente, financeiro nem usuários", () => {
    for (const r of ["reserva_valores", "precos", "cliente", "financeiro", "usuarios", "itens_compra"] as const) {
      for (const a of ACOES) expect(pode("equipe", r, a)).toBe(false);
    }
  });

  it("Gestor nunca alcança financeiro nem usuários", () => {
    for (const r of ["financeiro", "usuarios"] as const) {
      for (const a of ACOES) expect(pode("gestor", r, a)).toBe(false);
    }
  });

  it("o Dono lê tudo", () => {
    for (const r of RECURSOS) expect(pode("dono", r, "ler")).toBe(true);
  });

  it("papel ou recurso desconhecido não tem acesso (falha fechada)", () => {
    expect(pode("visitante" as never, "painel", "ler")).toBe(false);
    expect(pode("dono", "inexistente" as never, "ler")).toBe(false);
  });

  it("lista os recursos visíveis por papel", () => {
    expect(recursosVisiveis("equipe")).not.toContain("financeiro");
    expect(recursosVisiveis("dono")).toContain("financeiro");
  });

  it("a tabela de políticas é a única fonte (sem papéis fora dela)", () => {
    expect(Object.keys(POLITICAS).sort()).toEqual([...RECURSOS].sort());
  });
});
