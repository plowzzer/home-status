import { isDate, type DateString } from "./dates";

// Desistência: quem desistiu, quando, e o valor retido (que fica com você). Módulo puro.

export const CANCELLERS = ["guest", "host", "platform"] as const;
export type Canceller = (typeof CANCELLERS)[number];

export const CANCELLER_LABEL: Record<Canceller, string> = {
  guest: "Hóspede",
  host: "Anfitrião",
  platform: "Plataforma",
};

export type CancellationData = { cancelledBy: string; date: DateString; retainedAmountCents: number };

export function isCanceller(v: string): v is Canceller {
  return (CANCELLERS as readonly string[]).includes(v);
}

/** null quando está tudo certo; senão a mensagem para mostrar. */
export function validateCancellation(d: CancellationData, grossAmountCents: number): string | null {
  if (!isCanceller(d.cancelledBy)) return "Informe quem desistiu.";
  if (!isDate(d.date)) return "Informe a data da desistência.";
  if (!Number.isInteger(d.retainedAmountCents) || d.retainedAmountCents < 0) return "Informe um valor retido válido.";
  if (d.retainedAmountCents > grossAmountCents) return "O valor retido não pode ser maior que o valor bruto da reserva.";
  return null;
}
