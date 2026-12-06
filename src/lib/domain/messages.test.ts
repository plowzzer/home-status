import { describe, expect, it } from "vitest";
import { unknownFields, fillTemplate, reservationValues } from "./messages";

const reservation = {
  customerName: "Maria Souza",
  propertyName: "Casa da Praia",
  checkIn: "2026-12-20",
  checkOut: "2026-12-27",
  checkinTime: "15:00",
  checkoutTime: "11:00",
  guests: 4,
};

describe("valoresDaReserva", () => {
  it("formata datas em dd/mm/aaaa e conta as noites", () => {
    expect(reservationValues(reservation)).toEqual({
      nome: "Maria Souza",
      imovel: "Casa da Praia",
      entrada: "20/12/2026",
      saida: "27/12/2026",
      checkin: "15:00",
      checkout: "11:00",
      hospedes: "4",
      noites: "7",
    });
  });

  it("sem cliente usa 'hóspede'", () => {
    expect(reservationValues({ ...reservation, customerName: null }).nome).toBe("hóspede");
    expect(reservationValues({ ...reservation, customerName: "  " }).nome).toBe("hóspede");
  });

  it("noites cruza a virada de mês e de ano", () => {
    expect(reservationValues({ ...reservation, checkIn: "2026-12-30", checkOut: "2027-01-02" }).noites).toBe("3");
  });
});

describe("preencherModelo", () => {
  const v = reservationValues(reservation);

  it("preenche os campos conhecidos, inclusive repetidos", () => {
    expect(fillTemplate("Olá, {nome}! {nome}, sua entrada é {entrada} às {checkin}.", v)).toBe(
      "Olá, Maria Souza! Maria Souza, sua entrada é 20/12/2026 às 15:00.",
    );
  });

  it("aceita espaços e maiúsculas dentro das chaves", () => {
    expect(fillTemplate("{ Nome } em {IMOVEL}", v)).toBe("Maria Souza em Casa da Praia");
  });

  it("deixa campo desconhecido como está", () => {
    expect(fillTemplate("Oi {apelido}, são {noites} noites", v)).toBe("Oi {apelido}, são 7 noites");
  });

  it("não reprocessa o valor inserido", () => {
    expect(fillTemplate("{nome}", { ...v, nome: "{imovel}" })).toBe("{imovel}");
  });

  it("texto sem campos volta igual", () => {
    expect(fillTemplate("Bem-vindo!", v)).toBe("Bem-vindo!");
  });
});

describe("camposDesconhecidos", () => {
  it("lista só o que o sistema não conhece, sem repetir", () => {
    expect(unknownFields("{nome} {apelido} {apelido} {Senha}")).toEqual(["apelido", "Senha"]);
  });

  it("modelo só com campos conhecidos não tem aviso", () => {
    expect(unknownFields("{nome}, {entrada} a {saida}")).toEqual([]);
  });
});
