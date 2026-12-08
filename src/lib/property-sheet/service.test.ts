import { beforeEach, describe, expect, it } from "vitest";
import * as calendar from "@/lib/calendar/service";
import { newScenario, ok, type Scenario } from "@/lib/testing/helpers";
import { addAmenity, getSheet, removeAmenity, saveAmenities, updateSheet } from "./service";

let s: Scenario;
beforeEach(() => {
  s = newScenario();
});

const sheet = () => ok(getSheet(s.db, s.owner, s.houseId));
const amenity = (name: string) => sheet().amenities.find((a) => a.name === name);

describe("ficha do imóvel", () => {
  it("começa vazia e grava só os campos enviados", () => {
    expect(sheet().info.wifiPassword).toBe("");
    ok(updateSheet(s.db, s.owner, s.houseId, { wifiPassword: " peixe123 ", bedrooms: 2 }));
    ok(updateSheet(s.db, s.owner, s.houseId, { address: "Rua do Mar, 1" }));
    expect(sheet().info).toMatchObject({ wifiPassword: "peixe123", bedrooms: 2, address: "Rua do Mar, 1", beds: null });
  });

  it("só o Dono escreve; Gestor e Equipe liberada leem inclusive os acessos", () => {
    ok(updateSheet(s.db, s.owner, s.houseId, { lockCode: "4321" }));
    for (const actor of [s.manager, s.staff]) {
      expect(updateSheet(s.db, actor, s.houseId, { lockCode: "0" })).toMatchObject({ reason: "no_permission" });
      expect(addAmenity(s.db, actor, s.houseId, { category: "outdoor", name: "Caiaque", note: "" })).toMatchObject({ reason: "no_permission" });
      expect(saveAmenities(s.db, actor, s.houseId, [])).toMatchObject({ reason: "no_permission" });
    }
    expect(ok(getSheet(s.db, s.manager, s.houseId)).info.lockCode).toBe("4321");
    expect(getSheet(s.db, s.staff, s.houseId)).toMatchObject({ reason: "not_found" });
    ok(calendar.setStaffProperties(s.db, s.owner, s.staff.id, [s.houseId]));
    expect(ok(getSheet(s.db, s.staff, s.houseId)).info.lockCode).toBe("4321");
    expect(getSheet(s.db, s.staff, s.apartmentId)).toMatchObject({ reason: "not_found" });
  });

  it("imóvel desativado: só o Dono abre a ficha", () => {
    ok(calendar.updateProperty(s.db, s.owner, s.houseId, { active: false }));
    expect(getSheet(s.db, s.owner, s.houseId).ok).toBe(true);
    expect(getSheet(s.db, s.manager, s.houseId).ok).toBe(false);
  });
});

describe("comodidades", () => {
  it("marca, remarca e volta a não informado", () => {
    const mark = (status: string, note = "") => ok(saveAmenities(s.db, s.owner, s.houseId, [{ key: "hair_dryer", id: null, status, note }]));
    mark("yes", "no armário");
    expect(amenity("Secador de cabelo")).toMatchObject({ status: "yes", note: "no armário" });
    mark("no");
    expect(amenity("Secador de cabelo")).toMatchObject({ status: "no", note: "" });
    mark("unknown");
    expect(amenity("Secador de cabelo")).toMatchObject({ status: "unknown", id: null });
    mark("unknown", "confirmar");
    expect(amenity("Secador de cabelo")).toMatchObject({ status: "unknown", note: "confirmar" });
  });

  it("recusa chave ou marcação inventada", () => {
    expect(saveAmenities(s.db, s.owner, s.houseId, [{ key: "jetpack", id: null, status: "yes", note: "" }]).ok).toBe(false);
    expect(saveAmenities(s.db, s.owner, s.houseId, [{ key: "wifi", id: null, status: "talvez", note: "" }]).ok).toBe(false);
  });

  it("acrescenta item do usuário, sem repetir nome, e remove", () => {
    ok(addAmenity(s.db, s.owner, s.houseId, { category: "outdoor", name: "Caiaque", note: "2 lugares" }));
    expect(addAmenity(s.db, s.owner, s.houseId, { category: "outdoor", name: "caiaque", note: "" }).ok).toBe(false);
    expect(addAmenity(s.db, s.owner, s.houseId, { category: "kitchen", name: "wi-fi", note: "" }).ok).toBe(false);
    const added = amenity("Caiaque")!;
    expect(added).toMatchObject({ category: "outdoor", status: "yes", key: null });
    ok(saveAmenities(s.db, s.owner, s.houseId, [{ key: null, id: added.id, status: "no", note: "quebrou" }]));
    expect(amenity("Caiaque")).toMatchObject({ status: "no", note: "quebrou" });
    ok(removeAmenity(s.db, s.owner, added.id!));
    expect(amenity("Caiaque")).toBeUndefined();
  });

  it("não remove item da lista pronta", () => {
    ok(saveAmenities(s.db, s.owner, s.houseId, [{ key: "hair_dryer", id: null, status: "yes", note: "" }]));
    expect(removeAmenity(s.db, s.owner, amenity("Secador de cabelo")!.id!)).toMatchObject({ reason: "not_found" });
    expect(amenity("Secador de cabelo")?.status).toBe("yes");
  });

  it("não altera item acrescentado de outro imóvel", () => {
    ok(addAmenity(s.db, s.owner, s.houseId, { category: "outdoor", name: "Caiaque", note: "" }));
    ok(saveAmenities(s.db, s.owner, s.apartmentId, [{ key: null, id: amenity("Caiaque")!.id, status: "no", note: "" }]));
    expect(amenity("Caiaque")?.status).toBe("yes");
  });
});
