import { beforeEach, describe, expect, it } from "vitest";
import * as cal from "@/lib/calendar/service";
import { baseReservation, newScenario, ok, type Scenario } from "@/lib/testing/helpers";
import * as s from "./service";

let c: Scenario;

beforeEach(() => {
  c = newScenario();
});

const names = () => cal.listChannels(c.db).map((x) => x.name);
const idOf = (name: string) => cal.listChannels(c.db).find((x) => x.name === name)!.id;

describe("Canais", () => {
  it("o Dono cria, renomeia e remove um canal sem reservas", () => {
    const id = ok(s.createChannel(c.db, c.owner, " Vrbo ")).id;
    ok(s.updateChannel(c.db, c.owner, id, { name: "VRBO" }));
    expect(names()).toEqual(["Airbnb", "Booking", "Direto", "VRBO"]);
    ok(s.removeChannel(c.db, c.owner, id));
    expect(names()).toEqual(["Airbnb", "Booking", "Direto"]);
  });

  it("não repete nome nem aceita vazio ou longo demais", () => {
    for (const name of ["airbnb", "  ", "a".repeat(61)]) {
      expect(s.createChannel(c.db, c.owner, name)).toMatchObject({ ok: false, reason: "invalid" });
    }
    expect(s.updateChannel(c.db, c.owner, idOf("Direto"), { name: "Booking" })).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("canal com reserva, mesmo cancelada, não pode ser removido", () => {
    ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-20", "2026-12-27", { channelId: idOf("Booking") })));
    expect(s.removeChannel(c.db, c.owner, idOf("Booking"))).toMatchObject({ ok: false, reason: "invalid" });
    expect(ok(s.listChannelsWithUse(c.db, c.owner)).channels.find((x) => x.name === "Booking")?.inUse).toBe(true);
  });

  it("não deixa o app sem nenhum canal", () => {
    ok(s.removeChannel(c.db, c.owner, idOf("Airbnb")));
    ok(s.removeChannel(c.db, c.owner, idOf("Booking")));
    expect(s.removeChannel(c.db, c.owner, idOf("Direto"))).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("só o Dono mexe nos canais", () => {
    for (const actor of [c.manager, c.staff]) {
      for (const r of [s.listChannelsWithUse(c.db, actor), s.createChannel(c.db, actor, "X"), s.updateChannel(c.db, actor, 1, { name: "X" }), s.setChannelActive(c.db, actor, 1, false), s.removeChannel(c.db, actor, 1)]) {
        expect(r).toMatchObject({ ok: false, reason: "no_permission" });
      }
    }
  });
});

const iconOf = (name: string) => cal.listChannels(c.db).find((x) => x.name === name)!.icon;
const enabled = (propertyId: number) => cal.channelsByProperty(c.db, [propertyId])[propertyId].map((id) => cal.listChannels(c.db).find((x) => x.id === id)!.name);
const reserve = (propertyId: number, channel: string) => cal.createReservation(c.db, c.owner, baseReservation(propertyId, "2026-12-20", "2026-12-22", { channelId: idOf(channel) }));

describe("ícone do canal", () => {
  it("Airbnb e Booking já vêm com o logo; Direto com o ícone padrão", () => {
    expect([iconOf("Airbnb"), iconOf("Booking"), iconOf("Direto")]).toEqual(["airbnb", "booking", "handshake"]);
  });

  it("o Dono escolhe o ícone ao criar e ao editar; ícone desconhecido é recusado", () => {
    ok(s.createChannel(c.db, c.owner, "Indicação", "phone"));
    expect(iconOf("Indicação")).toBe("phone");
    ok(s.updateChannel(c.db, c.owner, idOf("Direto"), { icon: "key" }));
    expect(iconOf("Direto")).toBe("key");
    expect(s.updateChannel(c.db, c.owner, idOf("Direto"), { icon: "nada" })).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.createChannel(c.db, c.owner, "Outro", "nada")).toMatchObject({ ok: false, reason: "invalid" });
  });
});

describe("canais usados no sistema e em cada imóvel", () => {
  it("canal novo vale para todos os imóveis", () => {
    ok(s.createChannel(c.db, c.owner, "Vrbo"));
    expect(enabled(c.houseId)).toEqual(["Airbnb", "Booking", "Direto", "Vrbo"]);
  });

  it("canal desativado no sistema sai de todos os imóveis e não recebe reserva", () => {
    ok(s.setChannelActive(c.db, c.owner, idOf("Booking"), false));
    expect(enabled(c.houseId)).toEqual(["Airbnb", "Direto"]);
    expect(reserve(c.houseId, "Booking")).toMatchObject({ ok: false, reason: "invalid" });
    ok(s.setChannelActive(c.db, c.owner, idOf("Booking"), true));
    expect(enabled(c.houseId)).toEqual(["Airbnb", "Booking", "Direto"]);
  });

  it("canal desligado num imóvel não recebe reserva nele, só nos outros", () => {
    ok(cal.updateProperty(c.db, c.owner, c.houseId, { channelIds: [idOf("Airbnb"), idOf("Direto")] }));
    expect(enabled(c.houseId)).toEqual(["Airbnb", "Direto"]);
    expect(enabled(c.apartmentId)).toEqual(["Airbnb", "Booking", "Direto"]);
    expect(reserve(c.houseId, "Booking")).toMatchObject({ ok: false, reason: "invalid" });
    expect(reserve(c.apartmentId, "Booking").ok).toBe(true);
  });

  it("o que estava desligado no imóvel continua desligado depois de desativar e reativar o canal", () => {
    ok(cal.updateProperty(c.db, c.owner, c.houseId, { channelIds: [idOf("Airbnb"), idOf("Direto")] }));
    ok(s.setChannelActive(c.db, c.owner, idOf("Booking"), false));
    ok(cal.updateProperty(c.db, c.owner, c.houseId, { channelIds: [idOf("Airbnb"), idOf("Direto")] }));
    ok(s.setChannelActive(c.db, c.owner, idOf("Booking"), true));
    expect(enabled(c.houseId)).toEqual(["Airbnb", "Direto"]);
  });

  it("nenhum imóvel fica sem canal", () => {
    expect(cal.updateProperty(c.db, c.owner, c.houseId, { channelIds: [] })).toMatchObject({ ok: false, reason: "invalid" });
    ok(cal.updateProperty(c.db, c.owner, c.houseId, { channelIds: [idOf("Booking")] }));
    expect(s.setChannelActive(c.db, c.owner, idOf("Booking"), false)).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.removeChannel(c.db, c.owner, idOf("Booking"))).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("imóvel inativo também conta: reativado, ele ainda tem canal", () => {
    ok(cal.updateProperty(c.db, c.owner, c.houseId, { channelIds: [idOf("Booking")] }));
    ok(cal.updateProperty(c.db, c.owner, c.houseId, { active: false }));
    expect(s.setChannelActive(c.db, c.owner, idOf("Booking"), false)).toMatchObject({ ok: false, reason: "invalid" });
    expect(s.removeChannel(c.db, c.owner, idOf("Booking"))).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("não desativa o último canal ativo do app", () => {
    ok(s.setChannelActive(c.db, c.owner, idOf("Airbnb"), false));
    ok(s.setChannelActive(c.db, c.owner, idOf("Booking"), false));
    expect(s.setChannelActive(c.db, c.owner, idOf("Direto"), false)).toMatchObject({ ok: false, message: "O app precisa de pelo menos um canal ativo." });
  });

  it("imóvel novo já nasce só com os canais marcados, e precisa de um", () => {
    const novo = { name: "Chalé", checkinTime: "15:00", checkoutTime: "11:00", basePriceCents: 20000 };
    expect(cal.createProperty(c.db, c.owner, { ...novo, channelIds: [] })).toMatchObject({ ok: false, reason: "invalid" });
    const { id } = ok(cal.createProperty(c.db, c.owner, { ...novo, channelIds: [idOf("Direto")] }));
    expect(enabled(id)).toEqual(["Direto"]);
  });

  it("remove um canal que estava desligado num imóvel", () => {
    ok(cal.updateProperty(c.db, c.owner, c.houseId, { channelIds: [idOf("Airbnb"), idOf("Direto")] }));
    ok(s.removeChannel(c.db, c.owner, idOf("Booking")));
    expect(names()).toEqual(["Airbnb", "Direto"]);
  });
});
