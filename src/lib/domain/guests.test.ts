import { describe, expect, it } from "vitest";
import { ageAt, guestListText, headcount, whatsappLink } from "./guests";

describe("ageAt", () => {
  it("só soma o ano depois do aniversário", () => {
    expect(ageAt("2020-12-21", "2026-12-20")).toBe(5);
    expect(ageAt("2020-12-20", "2026-12-20")).toBe(6);
    expect(ageAt("", "2026-12-20")).toBeNull();
    expect(ageAt("2027-01-01", "2026-12-20")).toBeNull();
  });
});

describe("headcount", () => {
  it("conta o Cliente só se ele existir e for se hospedar", () => {
    expect(headcount({ hasCustomer: true, customerNotStaying: false, companions: 2 })).toBe(3);
    expect(headcount({ hasCustomer: true, customerNotStaying: true, companions: 2 })).toBe(2);
    expect(headcount({ hasCustomer: false, customerNotStaying: false, companions: 2 })).toBe(2);
  });
});

describe("guestListText", () => {
  const base = { propertyName: "Casa", checkIn: "2026-12-20", checkOut: "2026-12-27", checkinTime: "15:00", checkoutTime: "11:00" };

  it("numera as pessoas e omite o que não foi informado", () => {
    expect(
      guestListText({
        ...base,
        people: [
          { name: "Maria", document: "123", birthDate: "1990-02-01" },
          { name: "João", document: "", birthDate: "" },
        ],
        carPlate: "ABC1D23",
        carModel: "Onix prata",
      }),
    ).toBe(
      "Lista de hóspedes: Casa\nEntrada: 20/12/2026 às 15:00\nSaída: 27/12/2026 às 11:00\n\n1. Maria, documento 123, nascimento 01/02/1990 (36 anos)\n2. João\n\nCarro: Onix prata, placa ABC1D23",
    );
  });

  it("sem carro não escreve a linha do carro", () => {
    expect(guestListText({ ...base, people: [], carPlate: "", carModel: "" })).not.toContain("Carro");
  });
});

describe("whatsappLink", () => {
  it("assume Brasil sem DDI e respeita o + digitado", () => {
    expect(whatsappLink("(11) 99999-0000")).toBe("https://wa.me/5511999990000");
    expect(whatsappLink("+1 415 555 0000")).toBe("https://wa.me/14155550000");
    expect(whatsappLink("55 11 99999-0000")).toBe("https://wa.me/5511999990000");
    expect(whatsappLink("016 99999-0000")).toBe("https://wa.me/5516999990000");
    expect(whatsappLink("9999-0000")).toBeNull();
  });
});
