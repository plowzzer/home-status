import { ehData, type Data } from "./datas";

/** Ocupa as noites de [entrada, saída): sair e entrar no mesmo dia não conflita. */
export type Faixa = { entrada: Data; saida: Data };

export type Ocupacao = Faixa & { id: number; tipo: "reserva" | "bloqueio"; cancelada?: boolean };

export function sobrepoe(a: Faixa, b: Faixa): boolean {
  return a.entrada < b.saida && b.entrada < a.saida;
}

export function validarFaixa(f: Faixa): string | null {
  if (!ehData(f.entrada) || !ehData(f.saida)) return "Informe datas válidas.";
  if (f.saida <= f.entrada) return "A saída precisa ser depois da entrada.";
  return null;
}

/**
 * Devolve a ocupação que impede o período, ou null se está livre.
 * Reserva confirmada impede qualquer coisa; Bloqueio só impede Reserva; Bloqueios podem se sobrepor;
 * Reserva cancelada libera as datas.
 */
export function acharConflito(
  nova: Faixa & { tipo: "reserva" | "bloqueio" },
  existentes: Ocupacao[],
  ignorar?: { tipo: "reserva" | "bloqueio"; id: number },
): Ocupacao | null {
  for (const o of existentes) {
    if (ignorar && o.tipo === ignorar.tipo && o.id === ignorar.id) continue;
    if (o.tipo === "reserva" && o.cancelada) continue;
    if (nova.tipo === "bloqueio" && o.tipo === "bloqueio") continue;
    if (sobrepoe(nova, o)) return o;
  }
  return null;
}
