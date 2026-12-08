import { describe, expect, it } from "vitest";
import * as calendar from "@/lib/calendar/service";
import { removeChannel, createChannel } from "@/lib/channels/service";
import { baseReservation, newScenario, ok } from "@/lib/testing/helpers";
import { getReservationDetail, setReservationCode } from "./service";

const AIRBNB = 1;

describe("ID do anúncio", () => {
  it("grava a partir do endereço, não repete entre imóveis e apaga em branco", () => {
    const s = newScenario();
    ok(calendar.updateProperty(s.db, s.owner, s.houseId, { listings: [{ channelId: AIRBNB, listingId: "https://airbnb.com.br/rooms/123?x=1" }] }));
    expect(calendar.listingsByProperty(s.db, s.owner)[s.houseId]).toEqual({ [AIRBNB]: "123" });
    const repeated = calendar.updateProperty(s.db, s.owner, s.apartmentId, { listings: [{ channelId: AIRBNB, listingId: "123" }] });
    expect(repeated).toMatchObject({ ok: false, message: expect.stringContaining("Casa da Praia") });
    ok(calendar.updateProperty(s.db, s.owner, s.houseId, { name: "Casa" })); // sem o campo, fica como está
    expect(calendar.listingsByProperty(s.db, s.owner)[s.houseId]).toEqual({ [AIRBNB]: "123" });
    ok(calendar.updateProperty(s.db, s.owner, s.houseId, { listings: [{ channelId: AIRBNB, listingId: " " }] }));
    expect(calendar.listingsByProperty(s.db, s.owner)[s.houseId]).toBeUndefined();
  });

  it("grava já no cadastro e recusa canal desconhecido", () => {
    const s = newScenario();
    const data = { name: "Flat", checkinTime: "14:00", checkoutTime: "12:00", basePriceCents: 20000 };
    const id = ok(calendar.createProperty(s.db, s.owner, { ...data, listings: [{ channelId: AIRBNB, listingId: "77" }] })).id;
    expect(calendar.listingsByProperty(s.db, s.owner)[id]).toEqual({ [AIRBNB]: "77" });
    expect(calendar.createProperty(s.db, s.owner, { ...data, listings: [{ channelId: 999, listingId: "1" }] })).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("a Equipe só enxerga os dos imóveis liberados, e remover o canal leva o ID junto", () => {
    const s = newScenario();
    const channelId = ok(createChannel(s.db, s.owner, "Vrbo", "globe")).id;
    ok(calendar.updateProperty(s.db, s.owner, s.houseId, { listings: [{ channelId, listingId: "9" }] }));
    expect(calendar.listingsByProperty(s.db, s.staff)).toEqual({});
    ok(removeChannel(s.db, s.owner, channelId));
    expect(calendar.listingsByProperty(s.db, s.owner)).toEqual({});
  });
});

describe("código da reserva", () => {
  it("é padronizado, único entre as confirmadas do canal e liberado pela desistência", () => {
    const s = newScenario();
    const first = ok(calendar.createReservation(s.db, s.owner, baseReservation(s.houseId, "2026-12-07", "2026-12-09", { externalCode: " hm abc1 " }))).id;
    const detail = getReservationDetail(s.db, s.owner, first);
    expect(ok(detail).reservation.externalCode).toBe("HMABC1");

    const again = baseReservation(s.houseId, "2026-12-10", "2026-12-12", { externalCode: "HMABC1" });
    expect(calendar.createReservation(s.db, s.owner, again)).toMatchObject({ ok: false, reason: "invalid" });
    ok(setReservationCode(s.db, s.manager, first, "HMABC1")); // a própria reserva não conflita
    expect(setReservationCode(s.db, s.staff, first, "X").ok).toBe(false);

    ok(calendar.registerCancellation(s.db, s.owner, first, { cancelledBy: "guest", date: "2026-12-01", retainedAmountCents: 0 }));
    ok(calendar.createReservation(s.db, s.owner, again));
  });
});
