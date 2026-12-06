/**
 * O canal mais usado por um cliente. Recebe os canais das estadias, da mais recente para a mais antiga:
 * em caso de empate, vence o que o cliente usou por último.
 */
export function mostUsedChannel(channelsMostRecentFirst: string[]): string | null {
  const count = new Map<string, number>();
  for (const c of channelsMostRecentFirst) count.set(c, (count.get(c) ?? 0) + 1);
  let best: string | null = null;
  for (const [name, n] of count) {
    if (best === null || n > count.get(best)!) best = name;
  }
  return best;
}
