import { describe, expect, it } from "vitest";
import { mostUsedChannel } from "./customer-stats";

describe("mostUsedChannel", () => {
  it("é o canal com mais estadias", () => {
    expect(mostUsedChannel(["Direto", "Airbnb", "Airbnb"])).toBe("Airbnb");
  });

  it("no empate, vence o mais recente", () => {
    expect(mostUsedChannel(["Booking", "Airbnb"])).toBe("Booking");
    expect(mostUsedChannel(["Airbnb", "Booking", "Booking", "Airbnb"])).toBe("Airbnb");
  });

  it("sem estadias, não há canal", () => {
    expect(mostUsedChannel([])).toBeNull();
  });
});
