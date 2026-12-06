export const MAX_FAILURES = 5;
export const WINDOW_MS = 15 * 60 * 1000;

/** Regra pura: com 5 falhas dentro de 15 minutos, bloqueia até 15 minutos depois da última. */
export function checkAttempts(failures: Date[], now: Date): { blocked: boolean; until?: Date } {
  const recent = failures
    .filter((f) => now.getTime() - f.getTime() < WINDOW_MS)
    .sort((a, b) => a.getTime() - b.getTime());
  if (recent.length < MAX_FAILURES) return { blocked: false };
  const until = new Date(recent[recent.length - 1].getTime() + WINDOW_MS);
  return now < until ? { blocked: true, until } : { blocked: false };
}
