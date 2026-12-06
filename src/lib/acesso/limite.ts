export const MAX_FALHAS = 5;
export const JANELA_MS = 15 * 60 * 1000;

/** Regra pura: com 5 falhas dentro de 15 minutos, bloqueia até 15 minutos depois da última. */
export function avaliarTentativas(falhas: Date[], agora: Date): { bloqueado: boolean; ate?: Date } {
  const recentes = falhas
    .filter((f) => agora.getTime() - f.getTime() < JANELA_MS)
    .sort((a, b) => a.getTime() - b.getTime());
  if (recentes.length < MAX_FALHAS) return { bloqueado: false };
  const ate = new Date(recentes[recentes.length - 1].getTime() + JANELA_MS);
  return agora < ate ? { bloqueado: true, ate } : { bloqueado: false };
}
