import { listarNoites, type Data } from "./datas";

/** Vale para as noites de [inicio, fim). */
export type Ajuste = { id: number; inicio: Data; fim: Data; precoCentavos: number; estadiaMinima: number | null };

/** Entre ajustes que cobrem a mesma noite, o mais recente (maior id) vence. */
export function ajusteDaNoite(data: Data, ajustes: Ajuste[]): Ajuste | null {
  let vencedor: Ajuste | null = null;
  for (const a of ajustes) {
    if (a.inicio <= data && data < a.fim && (!vencedor || a.id > vencedor.id)) vencedor = a;
  }
  return vencedor;
}

export function precoDaNoite(data: Data, precoBase: number, ajustes: Ajuste[]): number {
  return ajusteDaNoite(data, ajustes)?.precoCentavos ?? precoBase;
}

export function valorSugerido(entrada: Data, saida: Data, precoBase: number, ajustes: Ajuste[]): number {
  return listarNoites(entrada, saida).reduce((total, n) => total + precoDaNoite(n, precoBase, ajustes), 0);
}

export function estadiaMinimaNaEntrada(entrada: Data, ajustes: Ajuste[]): number | null {
  return ajusteDaNoite(entrada, ajustes)?.estadiaMinima ?? null;
}
