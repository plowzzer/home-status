/** Os canais que pelo menos um dos imóveis usa. `offIn` são os imóveis que desligaram o canal. */
export function channelsUsedBy<T extends { offIn: number[] }>(channels: T[], propertyIds: number[]): T[] {
  return channels.filter((c) => propertyIds.some((id) => !c.offIn.includes(id)));
}
