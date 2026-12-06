/** Data de estadia: texto AAAA-MM-DD, sem hora nem fuso. */
export type Data = string;

const FORMATO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DIA_MS = 24 * 60 * 60 * 1000;

function paraUtc(d: Data): number {
  const [a, m, dia] = d.split("-").map(Number);
  return Date.UTC(a, m - 1, dia);
}

function deUtc(ms: number): Data {
  return new Date(ms).toISOString().slice(0, 10);
}

export function ehData(s: string): boolean {
  const m = FORMATO.exec(s);
  if (!m) return false;
  const [, a, mes, dia] = m.map(Number);
  const d = new Date(Date.UTC(a, mes - 1, dia));
  return d.getUTCFullYear() === a && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

export function somarDias(d: Data, n: number): Data {
  return deUtc(paraUtc(d) + n * DIA_MS);
}

export function noitesEntre(entrada: Data, saida: Data): number {
  return Math.round((paraUtc(saida) - paraUtc(entrada)) / DIA_MS);
}

/** As noites ocupadas por [entrada, saída): a data de saída não entra. */
export function listarNoites(entrada: Data, saida: Data): Data[] {
  return Array.from({ length: Math.max(0, noitesEntre(entrada, saida)) }, (_, i) => somarDias(entrada, i));
}

/** 0 = domingo. */
export function diaDaSemana(d: Data): number {
  return new Date(paraUtc(d)).getUTCDay();
}

export function diasDoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

export type Mes = { ano: number; mes: number };

export function mesDe(texto: string | undefined | null): Mes | null {
  const m = /^(\d{4})-(\d{2})$/.exec(texto ?? "");
  if (!m) return null;
  const mes = Number(m[2]);
  return mes >= 1 && mes <= 12 ? { ano: Number(m[1]), mes } : null;
}

export function textoDoMes({ ano, mes }: Mes): string {
  return `${ano}-${String(mes).padStart(2, "0")}`;
}

export function mesDaData(d: Data): Mes {
  return { ano: Number(d.slice(0, 4)), mes: Number(d.slice(5, 7)) };
}

export function deslocarMes({ ano, mes }: Mes, n: number): Mes {
  const total = ano * 12 + (mes - 1) + n;
  return { ano: Math.floor(total / 12), mes: (total % 12) + 1 };
}

export function dataDoMes({ ano, mes }: Mes, dia: number): Data {
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** "Hoje" no fuso configurado (o app guarda datas sem fuso; só o "hoje" depende dele). */
export function hojeEm(fuso: string, agora = new Date()): Data {
  return new Intl.DateTimeFormat("en-CA", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
}
