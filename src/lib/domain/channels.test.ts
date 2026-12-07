import { describe, expect, it } from "vitest";
import { channelsUsedBy } from "./channels";

const channels = [
  { name: "Airbnb", offIn: [] },
  { name: "Booking", offIn: [1] },
  { name: "Direto", offIn: [1, 2] },
];
const names = (ids: number[]) => channelsUsedBy(channels, ids).map((x) => x.name);

describe("channelsUsedBy", () => {
  it("deixa os canais que pelo menos um dos imóveis usa", () => {
    expect(names([1])).toEqual(["Airbnb"]);
    expect(names([2])).toEqual(["Airbnb", "Booking"]);
    expect(names([1, 3])).toEqual(["Airbnb", "Booking", "Direto"]);
  });

  it("sem imóvel, não há canal", () => {
    expect(names([])).toEqual([]);
  });
});
