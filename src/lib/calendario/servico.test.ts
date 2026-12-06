import { beforeEach, describe, expect, it } from "vitest";
import { criarDb, type Db } from "@/db/client";
import { aplicarMigracoes } from "@/db/migrar";
import { usuario } from "@/db/schema";
import type { Papel } from "@/lib/acesso/politicas";
import * as s from "./servico";

let db: Db;
let dono: s.Quem;
let gestor: s.Quem;
let equipe: s.Quem;
let casaId: number;
let apId: number;

function novoUsuario(papel: Papel, email: string): s.Quem {
  const u = db.insert(usuario).values({ nome: papel, email, senhaHash: "x", papel, criadoEm: new Date() }).returning().get();
  return { id: u.id, papel };
}

function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error("esperava ok: " + JSON.stringify(r));
  return r as Extract<T, { ok: true }>;
}

const reserva = (imovelId: number, entrada: string, saida: string, extra: Partial<s.DadosReserva> = {}): s.DadosReserva => ({
  imovelId,
  canalId: 1,
  entrada,
  saida,
  hospedes: 2,
  valorBrutoCentavos: null,
  ...extra,
});

beforeEach(() => {
  db = criarDb(":memory:");
  aplicarMigracoes(db);
  dono = novoUsuario("dono", "dono@x.com");
  gestor = novoUsuario("gestor", "gestor@x.com");
  equipe = novoUsuario("equipe", "equipe@x.com");
  casaId = ok(s.criarImovel(db, dono, { nome: "Casa da Praia", checkin: "15:00", checkout: "11:00", precoBaseCentavos: 30000 })).id;
  apId = ok(s.criarImovel(db, dono, { nome: "Apartamento", checkin: "14:00", checkout: "10:00", precoBaseCentavos: 20000 })).id;
});

describe("imóveis e quem os vê", () => {
  it("só o Dono cadastra imóvel", () => {
    const r = s.criarImovel(db, gestor, { nome: "X", checkin: "15:00", checkout: "11:00", precoBaseCentavos: 1000 });
    expect(r).toMatchObject({ ok: false, motivo: "sem_permissao" });
    expect(s.criarImovel(db, equipe, { nome: "X", checkin: "15:00", checkout: "11:00", precoBaseCentavos: 1000 }).ok).toBe(false);
  });

  it("valida nome, horários e preço", () => {
    expect(s.criarImovel(db, dono, { nome: " ", checkin: "15:00", checkout: "11:00", precoBaseCentavos: 1000 })).toMatchObject({ ok: false, motivo: "invalido" });
    expect(s.criarImovel(db, dono, { nome: "A", checkin: "25:00", checkout: "11:00", precoBaseCentavos: 1000 })).toMatchObject({ ok: false, motivo: "invalido" });
    expect(s.criarImovel(db, dono, { nome: "A", checkin: "15:00", checkout: "11:00", precoBaseCentavos: 0 })).toMatchObject({ ok: false, motivo: "invalido" });
  });

  it("Dono e Gestor veem todos, com preço-base", () => {
    expect(s.listarImoveis(db, gestor).map((i) => [i.nome, i.precoBaseCentavos])).toEqual([
      ["Apartamento", 20000],
      ["Casa da Praia", 30000],
    ]);
  });

  it("Equipe vê só os imóveis liberados e nunca o preço-base", () => {
    expect(s.listarImoveis(db, equipe)).toEqual([]);
    ok(s.definirImoveisDaEquipe(db, dono, equipe.id, [apId]));
    const lista = s.listarImoveis(db, equipe);
    expect(lista.map((i) => i.nome)).toEqual(["Apartamento"]);
    expect(JSON.stringify(lista)).not.toMatch(/preco|20000/i);
    expect(s.imoveisDaEquipe(db, equipe.id)).toEqual([apId]);
  });

  it("só o Dono libera imóveis, e só para quem é Equipe", () => {
    expect(s.definirImoveisDaEquipe(db, gestor, equipe.id, [apId])).toMatchObject({ ok: false, motivo: "sem_permissao" });
    expect(s.definirImoveisDaEquipe(db, dono, gestor.id, [apId])).toMatchObject({ ok: false, motivo: "invalido" });
  });

  it("imóvel desativado some das listas normais", () => {
    ok(s.atualizarImovel(db, dono, apId, { ativo: false }));
    expect(s.listarImoveis(db, dono).map((i) => i.nome)).toEqual(["Casa da Praia"]);
    expect(s.listarImoveis(db, dono, { incluirInativos: true })).toHaveLength(2);
  });
});

describe("reservas", () => {
  it("sugere o valor pelo calendário quando não é informado", () => {
    ok(s.criarAjuste(db, dono, { imovelId: casaId, primeiraNoite: "2026-12-20", ultimaNoite: "2026-12-31", precoCentavos: 55000, estadiaMinima: null }));
    const r = ok(s.criarReserva(db, dono, reserva(casaId, "2026-12-19", "2026-12-22")));
    const lista = ok(s.reservasDoMes(db, dono, casaId, { ano: 2026, mes: 12 }));
    expect(lista.reservas.find((x) => x.id === r.id)?.valorBrutoCentavos).toBe(30000 + 55000 + 55000);
  });

  it("aceita valor informado, inclusive diferente do sugerido", () => {
    const r = ok(s.criarReserva(db, dono, reserva(casaId, "2026-12-10", "2026-12-12", { valorBrutoCentavos: 41000 })));
    expect(ok(s.reservasDoMes(db, dono, casaId, { ano: 2026, mes: 12 })).reservas.find((x) => x.id === r.id)?.valorBrutoCentavos).toBe(41000);
  });

  it("Gestor lança reserva; Equipe não", () => {
    expect(s.criarReserva(db, gestor, reserva(casaId, "2026-12-10", "2026-12-12")).ok).toBe(true);
    expect(s.criarReserva(db, equipe, reserva(casaId, "2026-12-14", "2026-12-16"))).toMatchObject({ ok: false, motivo: "sem_permissao" });
  });

  it("recusa sobreposição, mas aceita sair e entrar no mesmo dia", () => {
    ok(s.criarReserva(db, dono, reserva(casaId, "2026-12-10", "2026-12-15")));
    expect(s.criarReserva(db, dono, reserva(casaId, "2026-12-14", "2026-12-16"))).toMatchObject({ ok: false, motivo: "conflito" });
    expect(s.criarReserva(db, dono, reserva(casaId, "2026-12-15", "2026-12-18")).ok).toBe(true);
    expect(s.criarReserva(db, dono, reserva(casaId, "2026-12-08", "2026-12-10")).ok).toBe(true);
  });

  it("imóveis diferentes não se atrapalham", () => {
    ok(s.criarReserva(db, dono, reserva(casaId, "2026-12-10", "2026-12-15")));
    expect(s.criarReserva(db, dono, reserva(apId, "2026-12-10", "2026-12-15")).ok).toBe(true);
  });

  it("reserva cancelada libera as datas e continua no histórico", () => {
    const r = ok(s.criarReserva(db, dono, reserva(casaId, "2026-12-10", "2026-12-15")));
    ok(s.cancelarReserva(db, dono, r.id));
    expect(s.criarReserva(db, dono, reserva(casaId, "2026-12-10", "2026-12-15")).ok).toBe(true);
    const doMes = ok(s.reservasDoMes(db, dono, casaId, { ano: 2026, mes: 12 })).reservas;
    expect(doMes.find((x) => x.id === r.id)?.cancelada).toBe(true);
  });

  it("não cancela duas vezes nem reserva inexistente", () => {
    const r = ok(s.criarReserva(db, dono, reserva(casaId, "2026-12-10", "2026-12-15")));
    ok(s.cancelarReserva(db, dono, r.id));
    expect(s.cancelarReserva(db, dono, r.id)).toMatchObject({ ok: false, motivo: "invalido" });
    expect(s.cancelarReserva(db, dono, 999)).toMatchObject({ ok: false, motivo: "nao_encontrado" });
  });

  it("valida datas, hóspedes, canal e imóvel", () => {
    expect(s.criarReserva(db, dono, reserva(casaId, "2026-12-15", "2026-12-15"))).toMatchObject({ ok: false, motivo: "invalido" });
    expect(s.criarReserva(db, dono, reserva(casaId, "2026-12-10", "2026-12-12", { hospedes: 0 }))).toMatchObject({ ok: false, motivo: "invalido" });
    expect(s.criarReserva(db, dono, reserva(casaId, "2026-12-10", "2026-12-12", { canalId: 99 }))).toMatchObject({ ok: false, motivo: "invalido" });
    expect(s.criarReserva(db, dono, reserva(999, "2026-12-10", "2026-12-12"))).toMatchObject({ ok: false, motivo: "nao_encontrado" });
    ok(s.atualizarImovel(db, dono, apId, { ativo: false }));
    expect(s.criarReserva(db, dono, reserva(apId, "2026-12-10", "2026-12-12"))).toMatchObject({ ok: false, motivo: "invalido" });
  });

  it("avisa, sem bloquear, quando a estadia é menor que o mínimo do ajuste", () => {
    ok(s.criarAjuste(db, dono, { imovelId: casaId, primeiraNoite: "2026-12-20", ultimaNoite: "2026-12-31", precoCentavos: 55000, estadiaMinima: 5 }));
    const r = ok(s.criarReserva(db, dono, reserva(casaId, "2026-12-22", "2026-12-24")));
    expect(r.aviso).toMatch(/5 noites/);
    expect(ok(s.criarReserva(db, dono, reserva(casaId, "2026-12-10", "2026-12-12"))).aviso).toBeUndefined();
  });
});

describe("bloqueios", () => {
  it("bloqueio sobre reserva existente é recusado; reserva sobre bloqueio também", () => {
    ok(s.criarReserva(db, dono, reserva(casaId, "2026-12-10", "2026-12-15")));
    expect(s.criarBloqueio(db, dono, { imovelId: casaId, primeiraNoite: "2026-12-12", ultimaNoite: "2026-12-13", motivo: "obra" })).toMatchObject({ ok: false, motivo: "conflito" });
    ok(s.criarBloqueio(db, dono, { imovelId: casaId, primeiraNoite: "2026-12-20", ultimaNoite: "2026-12-22", motivo: "obra" }));
    expect(s.criarReserva(db, dono, reserva(casaId, "2026-12-21", "2026-12-23"))).toMatchObject({ ok: false, motivo: "conflito" });
  });

  it("a última noite do bloqueio é inclusiva: a saída seguinte fica livre", () => {
    ok(s.criarBloqueio(db, dono, { imovelId: casaId, primeiraNoite: "2026-12-20", ultimaNoite: "2026-12-22", motivo: "" }));
    expect(s.criarReserva(db, dono, reserva(casaId, "2026-12-23", "2026-12-25")).ok).toBe(true);
    expect(s.criarReserva(db, dono, reserva(casaId, "2026-12-22", "2026-12-24"))).toMatchObject({ ok: false, motivo: "conflito" });
  });

  it("remover o bloqueio libera as datas; Equipe não bloqueia", () => {
    const b = ok(s.criarBloqueio(db, dono, { imovelId: casaId, primeiraNoite: "2026-12-20", ultimaNoite: "2026-12-22", motivo: "" }));
    expect(s.criarBloqueio(db, equipe, { imovelId: casaId, primeiraNoite: "2026-12-01", ultimaNoite: "2026-12-02", motivo: "" })).toMatchObject({ ok: false, motivo: "sem_permissao" });
    ok(s.removerBloqueio(db, dono, b.id));
    expect(s.criarReserva(db, dono, reserva(casaId, "2026-12-20", "2026-12-23")).ok).toBe(true);
  });
});

describe("ajustes de preço", () => {
  it("só quem vê preços os cria (Dono e Gestor); Equipe não", () => {
    const dados = { imovelId: casaId, primeiraNoite: "2026-12-20", ultimaNoite: "2026-12-31", precoCentavos: 55000, estadiaMinima: null };
    expect(s.criarAjuste(db, gestor, dados).ok).toBe(true);
    expect(s.criarAjuste(db, equipe, dados)).toMatchObject({ ok: false, motivo: "sem_permissao" });
  });

  it("valida período, preço e mínimo", () => {
    const base = { imovelId: casaId, primeiraNoite: "2026-12-20", ultimaNoite: "2026-12-31", precoCentavos: 55000, estadiaMinima: null };
    expect(s.criarAjuste(db, dono, { ...base, ultimaNoite: "2026-12-19" })).toMatchObject({ ok: false, motivo: "invalido" });
    expect(s.criarAjuste(db, dono, { ...base, precoCentavos: 0 })).toMatchObject({ ok: false, motivo: "invalido" });
    expect(s.criarAjuste(db, dono, { ...base, estadiaMinima: 0 })).toMatchObject({ ok: false, motivo: "invalido" });
  });

  it("remover o ajuste volta ao preço-base", () => {
    const a = ok(s.criarAjuste(db, dono, { imovelId: casaId, primeiraNoite: "2026-12-20", ultimaNoite: "2026-12-31", precoCentavos: 55000, estadiaMinima: null }));
    expect(ok(s.calendarioDoMes(db, dono, casaId, { ano: 2026, mes: 12 })).dias[19].precoCentavos).toBe(55000);
    ok(s.removerAjuste(db, dono, a.id));
    expect(ok(s.calendarioDoMes(db, dono, casaId, { ano: 2026, mes: 12 })).dias[19].precoCentavos).toBe(30000);
  });
});

describe("calendário por papel", () => {
  beforeEach(() => {
    ok(s.criarAjuste(db, dono, { imovelId: apId, primeiraNoite: "2026-12-20", ultimaNoite: "2026-12-31", precoCentavos: 77700, estadiaMinima: 4 }));
    ok(s.criarReserva(db, dono, reserva(apId, "2026-12-28", "2027-01-03", { valorBrutoCentavos: 123456 })));
    ok(s.criarBloqueio(db, dono, { imovelId: apId, primeiraNoite: "2026-12-05", ultimaNoite: "2026-12-06", motivo: "pintura" }));
    ok(s.definirImoveisDaEquipe(db, dono, equipe.id, [apId]));
  });

  it("Dono vê ocupação, preços e valor da reserva", () => {
    const c = ok(s.calendarioDoMes(db, dono, apId, { ano: 2026, mes: 12 }));
    expect(c.dias[29].noite?.tipo).toBe("reserva");
    expect(c.dias[19].precoCentavos).toBe(77700);
    expect(c.reservas[0].valorBrutoCentavos).toBe(123456);
    expect(c.ajustes?.[0].precoCentavos).toBe(77700);
  });

  it("Equipe vê a ocupação, mas nenhum valor, em lugar nenhum da resposta", () => {
    const c = ok(s.calendarioDoMes(db, equipe, apId, { ano: 2026, mes: 12 }));
    expect(c.dias[29].noite?.tipo).toBe("reserva");
    expect(c.bloqueios[0].motivo).toBe("pintura");
    const texto = JSON.stringify(c);
    expect(texto).not.toMatch(/123456|77700|20000|preco|valor/i);
    expect(c.ajustes).toBeUndefined();
  });

  it("Equipe não abre imóvel que não foi liberado", () => {
    expect(s.calendarioDoMes(db, equipe, casaId, { ano: 2026, mes: 12 })).toMatchObject({ ok: false, motivo: "nao_encontrado" });
    expect(s.reservasDoMes(db, equipe, casaId, { ano: 2026, mes: 12 })).toMatchObject({ ok: false, motivo: "nao_encontrado" });
  });

  it("reserva que cruza o mês aparece nos dois meses", () => {
    const dez = ok(s.calendarioDoMes(db, dono, apId, { ano: 2026, mes: 12 }));
    const jan = ok(s.calendarioDoMes(db, dono, apId, { ano: 2027, mes: 1 }));
    expect(dez.reservas).toHaveLength(1);
    expect(jan.reservas).toHaveLength(1);
    expect(jan.dias[0].noite?.tipo).toBe("reserva");
    expect(jan.dias[2].noite).toBeNull();
    expect(jan.dias[2].saidas).toHaveLength(1);
  });

  it("a linha do tempo junta os imóveis visíveis e respeita o papel", () => {
    expect(ok(s.linhaDoTempo(db, dono, [casaId, apId], { ano: 2026, mes: 12 })).imoveis.map((i) => i.imovel.nome)).toEqual(["Casa da Praia", "Apartamento"]);
    const paraEquipe = ok(s.linhaDoTempo(db, equipe, [casaId, apId], { ano: 2026, mes: 12 }));
    expect(paraEquipe.imoveis.map((i) => i.imovel.nome)).toEqual(["Apartamento"]);
    expect(JSON.stringify(paraEquipe)).not.toMatch(/preco|valor|77700/i);
  });
});

describe("estado da reserva", () => {
  it("deriva Concluída da data de saída", () => {
    expect(s.estadoDaReserva({ cancelada: false, saida: "2026-12-10" }, "2026-12-09")).toBe("confirmada");
    expect(s.estadoDaReserva({ cancelada: false, saida: "2026-12-10" }, "2026-12-10")).toBe("concluida");
    expect(s.estadoDaReserva({ cancelada: true, saida: "2026-12-10" }, "2026-12-20")).toBe("cancelada");
  });
});
