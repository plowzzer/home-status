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
    ok(s.renameChannel(c.db, c.owner, id, "VRBO"));
    expect(names()).toEqual(["Airbnb", "Booking", "Direto", "VRBO"]);
    ok(s.removeChannel(c.db, c.owner, id));
    expect(names()).toEqual(["Airbnb", "Booking", "Direto"]);
  });

  it("não repete nome nem aceita vazio ou longo demais", () => {
    for (const name of ["airbnb", "  ", "a".repeat(61)]) {
      expect(s.createChannel(c.db, c.owner, name)).toMatchObject({ ok: false, reason: "invalid" });
    }
    expect(s.renameChannel(c.db, c.owner, idOf("Direto"), "Booking")).toMatchObject({ ok: false, reason: "invalid" });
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
      for (const r of [s.listChannelsWithUse(c.db, actor), s.createChannel(c.db, actor, "X"), s.renameChannel(c.db, actor, 1, "X"), s.removeChannel(c.db, actor, 1)]) {
        expect(r).toMatchObject({ ok: false, reason: "no_permission" });
      }
    }
  });
});
