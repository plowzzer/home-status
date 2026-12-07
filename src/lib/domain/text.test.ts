import { describe, expect, it } from "vitest";
import { joinList } from "./text";

describe("joinList", () => {
  it('junta com vírgulas e "e" antes do último', () => {
    expect(joinList([])).toBe("");
    expect(joinList(["segunda"])).toBe("segunda");
    expect(joinList(["segunda", "quinta"])).toBe("segunda e quinta");
    expect(joinList(["segunda", "quinta", "sábado"])).toBe("segunda, quinta e sábado");
  });
});
