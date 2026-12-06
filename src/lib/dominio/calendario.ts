import { dataDoMes, diasDoMes, type Data, type Mes } from "./datas";
import { ajusteDaNoite, precoDaNoite, type Ajuste } from "./precos";

type Faixa = { id: number; entrada: Data; saida: Data };

export type DiaDoCalendario = {
  data: Data;
  /** A noite que começa nesta data está ocupada por quê? */
  noite: { tipo: "reserva" | "bloqueio"; id: number } | null;
  /** Reservas que terminam (saída) nesta data. */
  saidas: number[];
  comAjuste: boolean;
  estadiaMinima: number | null;
  /** Ausente quando quem consulta não pode ver valores. */
  precoCentavos?: number;
};

export type DadosDoImovel = {
  precoBase: number;
  ajustes: Ajuste[];
  reservas: (Faixa & { cancelada: boolean })[];
  bloqueios: Faixa[];
};

/**
 * Monta os dias de um mês. `comValores` é o ponto único que decide se preços e ajustes saem:
 * sem ele, nenhum valor entra no resultado, só a ocupação.
 */
export function montarMes(mes: Mes, dados: DadosDoImovel, comValores: boolean): DiaDoCalendario[] {
  const confirmadas = dados.reservas.filter((r) => !r.cancelada);
  return Array.from({ length: diasDoMes(mes.ano, mes.mes) }, (_, i) => {
    const data = dataDoMes(mes, i + 1);
    const reserva = confirmadas.find((r) => r.entrada <= data && data < r.saida);
    const bloqueio = dados.bloqueios.find((b) => b.entrada <= data && data < b.saida);
    const dia: DiaDoCalendario = {
      data,
      noite: reserva ? { tipo: "reserva", id: reserva.id } : bloqueio ? { tipo: "bloqueio", id: bloqueio.id } : null,
      saidas: confirmadas.filter((r) => r.saida === data).map((r) => r.id),
      comAjuste: false,
      estadiaMinima: null,
    };
    if (comValores) {
      const ajuste = ajusteDaNoite(data, dados.ajustes);
      dia.precoCentavos = precoDaNoite(data, dados.precoBase, dados.ajustes);
      dia.comAjuste = ajuste !== null;
      dia.estadiaMinima = ajuste?.estadiaMinima ?? null;
    }
    return dia;
  });
}
