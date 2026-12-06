import { describe, expect, it } from "vitest";
import { montarMes } from "./calendario";

const ajustes = [{ id: 1, inicio: "2026-12-20", fim: "2027-01-03", precoCentavos: 55000, estadiaMinima: 5 }];
const reservas = [
  { id: 10, entrada: "2026-11-29", saida: "2026-12-02", cancelada: false },
  { id: 11, entrada: "2026-12-30", saida: "2027-01-02", cancelada: false },
  { id: 12, entrada: "2026-12-10", saida: "2026-12-12", cancelada: true },
];
const bloqueios = [{ id: 20, entrada: "2026-12-15", saida: "2026-12-17" }];
const dados = { precoBase: 30000, ajustes, reservas, bloqueios };

describe("montarMes", () => {
  const dias = montarMes({ ano: 2026, mes: 12 }, dados, true);

  it("gera um dia para cada dia do mês", () => {
    expect(dias).toHaveLength(31);
    expect(dias[0].data).toBe("2026-12-01");
    expect(dias[30].data).toBe("2026-12-31");
  });
  it("reserva que entra no mês anterior ocupa as noites de 1/12 e marca a saída em 2/12", () => {
    expect(dias[0].noite).toEqual({ tipo: "reserva", id: 10 });
    expect(dias[1].noite).toBeNull();
    expect(dias[1].saidas).toEqual([10]);
  });
  it("reserva que sai no mês seguinte ocupa até 31/12", () => {
    expect(dias[29].noite).toEqual({ tipo: "reserva", id: 11 });
    expect(dias[30].noite).toEqual({ tipo: "reserva", id: 11 });
  });
  it("bloqueio ocupa a noite, mas a data final fica livre", () => {
    expect(dias[14].noite).toEqual({ tipo: "bloqueio", id: 20 });
    expect(dias[15].noite).toEqual({ tipo: "bloqueio", id: 20 });
    expect(dias[16].noite).toBeNull();
  });
  it("reserva cancelada não ocupa nada", () => {
    expect(dias[9].noite).toBeNull();
    expect(dias[11].saidas).toEqual([]);
  });
  it("traz preço do dia e marca os dias com ajuste", () => {
    expect(dias[0].precoCentavos).toBe(30000);
    expect(dias[0].comAjuste).toBe(false);
    expect(dias[19].precoCentavos).toBe(55000);
    expect(dias[19].comAjuste).toBe(true);
    expect(dias[19].estadiaMinima).toBe(5);
  });

  it("sem permissão de valores, nenhum preço nem ajuste vaza", () => {
    const semValores = montarMes({ ano: 2026, mes: 12 }, dados, false);
    for (const d of semValores) {
      expect(d).not.toHaveProperty("precoCentavos");
      expect(d.comAjuste).toBe(false);
      expect(d.estadiaMinima).toBeNull();
    }
    expect(JSON.stringify(semValores)).not.toMatch(/55000|30000/);
    expect(semValores[0].noite).toEqual({ tipo: "reserva", id: 10 });
  });
});
