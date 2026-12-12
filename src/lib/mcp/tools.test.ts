import { describe, expect, it } from "vitest";
import { createReservation } from "@/lib/calendar/service";
import { createCustomer, customerProfile } from "@/lib/customers/service";
import { addCompanion, saveStayDetails } from "@/lib/guests/service";
import { createTemplate } from "@/lib/messages/service";
import { createSuggestedStages, getBoard, saveStage } from "@/lib/pipeline/service";
import { addNote } from "@/lib/reservations/service";
import { baseReservation, dataCustomer, newScenario, ok } from "@/lib/testing/helpers";
import { callTool, toolsFor } from "./server";

const NOW = new Date("2026-12-10T12:00:00Z");

function setup() {
  const s = newScenario();
  const customerId = ok(createCustomer(s.db, s.owner, dataCustomer("Maria Silva", { email: "maria@segredo.com", remarks: "OBS-SECRETA", address: "RUA-SECRETA" }), NOW)).id;
  const reservationId = ok(createReservation(s.db, s.owner, baseReservation(s.houseId, "2026-12-20", "2026-12-23", { customerId, grossAmountCents: 777_77 }), NOW)).id;
  ok(addCompanion(s.db, s.owner, reservationId, { name: "João", document: "987.654.321-00", birthDate: "1999-03-04" }, NOW));
  ok(saveStayDetails(s.db, s.owner, reservationId, { carPlate: "ABC1D23", carModel: "CARRO-SECRETO", customerNotStaying: false }));
  ok(addNote(s.db, s.owner, reservationId, "chega tarde", NOW));
  ok(createSuggestedStages(s.db, s.owner, s.houseId));
  const templateId = ok(createTemplate(s.db, s.owner, { propertyId: s.houseId, title: "Oi", text: "Olá {nome}, valor {valor}" }, NOW)).id;
  const first = ok(getBoard(s.db, s.owner, s.houseId, "2026-12-10")).stages[0];
  ok(saveStage(s.db, s.owner, s.houseId, { name: first.name, tasks: "Confirmar", templateId }, first.id));
  const call = (level: "read" | "write", name: string, args: unknown = {}) => {
    const t = toolsFor(level).find((x) => x.name === name);
    if (!t) throw new Error(`sem a ferramenta ${name}`);
    const r = callTool(t, { db: s.db, actor: s.owner, now: NOW }, args);
    return { text: r.content[0].text, isError: "isError" in r };
  };
  return { ...s, call, customerId, reservationId };
}

describe("ferramentas do MCP", () => {
  it("a conexão de leitura não tem nenhuma ferramenta de gravação", () => {
    expect(toolsFor("read").every((t) => t.level === "read")).toBe(true);
    expect(toolsFor("write").length).toBeGreaterThan(toolsFor("read").length);
  });

  it("não há como apagar, registrar desistência nem mexer em usuários ou backup", () => {
    for (const t of toolsFor("write")) expect(t.name).not.toMatch(/remove|delete|cancel|end_|user|invit|backup|channel/);
  });

  it("nenhuma leitura devolve contato, documento, carro ou dinheiro da reserva", () => {
    const s = setup();
    const base = { propertyId: s.houseId, reservationId: s.reservationId, year: 2026, month: 12, scope: "upcoming", search: "" };
    const all = toolsFor("read").map((t) => {
      const r = s.call("read", t.name, base);
      expect(r.isError, `${t.name}: ${r.text}`).toBe(false);
      return r.text;
    });
    const joined = all.join("\n");
    expect(joined).toContain("Maria Silva");
    for (const secret of ["maria@segredo", "OBS-SECRETA", "RUA-SECRETA", "99999-0000", "123.456", "987.654", "1999-03-04", "ABC1D23", "CARRO-SECRETO", "77777", "777,77", "grossAmount", "balance"]) {
      expect(joined, secret).not.toContain(secret);
    }
  });

  it("alterar um cliente muda só o que foi enviado", () => {
    const s = setup();
    expect(s.call("write", "update_customer", { customerId: s.customerId, city: "Santos" }).isError).toBe(false);
    expect(ok(customerProfile(s.db, s.owner, s.customerId)).customer).toMatchObject({ name: "Maria Silva", email: "maria@segredo.com", city: "Santos" });
  });

  it("a ficha muda só nos campos enviados", () => {
    const s = setup();
    s.call("write", "update_property_sheet", { propertyId: s.houseId, wifiName: "casa", bedrooms: 2 });
    s.call("write", "update_property_sheet", { propertyId: s.houseId, wifiPassword: "123" });
    const sheet = JSON.parse(s.call("read", "get_property_sheet", { propertyId: s.houseId }).text);
    expect(sheet.info).toMatchObject({ wifiName: "casa", wifiPassword: "123", bedrooms: 2 });
  });

  it("estender a saída recalcula as parcelas de uma reserva mensal", () => {
    const s = setup();
    const created = JSON.parse(s.call("write", "create_reservation", { propertyId: s.apartmentId, channelId: 1, checkIn: "2027-01-05", checkOut: "2027-02-05", guests: 1, monthlyAmountCents: 100_000 }).text);
    expect(s.call("write", "update_stay", { reservationId: created.reservationId, checkOut: "2027-03-05" }).isError).toBe(false);
    expect(s.call("write", "update_stay", { reservationId: created.reservationId, grossAmountCents: 1 }).isError).toBe(true);
  });

  it("gravar sem enviar um campo não apaga o que existe", () => {
    const s = setup();
    const amenities = () => JSON.parse(s.call("read", "get_property_sheet", { propertyId: s.houseId }).text).amenities;
    const key = amenities()[0].key;
    s.call("write", "set_amenities", { propertyId: s.houseId, amenities: [{ key, status: "yes", note: "no quarto" }] });
    s.call("write", "set_amenities", { propertyId: s.houseId, amenities: [{ key, status: "no" }] });
    expect(amenities()[0]).toMatchObject({ status: "no", note: "no quarto" });
    s.call("write", "update_customer", { customerId: s.customerId, email: "", city: "Santos" });
    expect(ok(customerProfile(s.db, s.owner, s.customerId)).customer.email).toBe("maria@segredo.com");
  });

  it("não encurta uma reserva mensal, o que apagaria parcelas", () => {
    const s = setup();
    const created = JSON.parse(s.call("write", "create_reservation", { propertyId: s.apartmentId, channelId: 1, checkIn: "2027-01-05", checkOut: "2027-03-05", guests: 1, monthlyAmountCents: 100_000 }).text);
    expect(s.call("write", "update_stay", { reservationId: created.reservationId, checkOut: "2027-02-05" }).isError).toBe(true);
  });

  it("os erros do serviço voltam como mensagem", () => {
    const s = setup();
    const r = s.call("write", "create_reservation", { propertyId: s.houseId, channelId: 1, checkIn: "2026-12-21", checkOut: "2026-12-22", guests: 2 });
    expect(r.isError).toBe(true);
    expect(r.text).not.toBe("Não foi possível concluir.");
  });
});
