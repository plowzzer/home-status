import { beforeEach, describe, expect, it } from "vitest";
import * as cal from "@/lib/calendar/service";
import * as customers from "@/lib/customers/service";
import { baseReservation, dataCustomer, newScenario, ok, type Scenario } from "@/lib/testing/helpers";
import { weekAgenda } from "./service";

let c: Scenario;
const today = "2026-12-09"; // o período é 8 a 12

beforeEach(() => {
  c = newScenario();
});

describe("weekAgenda", () => {
  it("reúne chegadas, saídas e bloqueios dos imóveis do período", () => {
    const customerId = ok(customers.createCustomer(c.db, c.owner, dataCustomer("Joana P."))).id;
    ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-08", "2026-12-12", { customerId, grossAmountCents: 100000 })));
    ok(cal.createBlock(c.db, c.owner, { propertyId: c.apartmentId, firstNight: "2026-12-09", lastNight: "2026-12-10", reason: "Obra" }));
    const { week } = ok(weekAgenda(c.db, c.owner, today));
    expect(week.counters.arrivals).toBe(1);
    expect(week.counters.departures).toBe(1);
    expect(week.counters.occupiedNights).toBe(4);
    expect(week.days.flatMap((d) => d.events.map((e) => e.kind))).toEqual(["arrival", "stay", "block", "departure"]);
  });

  it("marca como incompleta a reserva sem cliente ou sem valor bruto", () => {
    ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-09", "2026-12-11", { grossAmountCents: 0 })));
    const { week } = ok(weekAgenda(c.db, c.manager, today));
    expect(week.incompleteArrivals).toHaveLength(1);
    expect(week.incompleteArrivals[0].missing).toEqual({ customer: true, amount: true });
  });

  it("ignora reservas canceladas", () => {
    const id = ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-09", "2026-12-11"))).id;
    ok(cal.registerCancellation(c.db, c.owner, id, { cancelledBy: "guest", date: "2026-12-01", retainedAmountCents: 0 }));
    const { week } = ok(weekAgenda(c.db, c.owner, today));
    expect(week.counters.arrivals).toBe(0);
  });

  it("a Equipe só vê os imóveis liberados, sem nada de incompleto", () => {
    ok(cal.createReservation(c.db, c.owner, baseReservation(c.houseId, "2026-12-09", "2026-12-11", { grossAmountCents: 0 })));
    ok(cal.createReservation(c.db, c.owner, baseReservation(c.apartmentId, "2026-12-09", "2026-12-11")));
    ok(cal.setStaffProperties(c.db, c.owner, c.staff.id, [c.houseId]));
    const { week } = ok(weekAgenda(c.db, c.staff, today));
    expect(week.rows.map((r) => r.property.id)).toEqual([c.houseId]);
    expect(week.counters.arrivals).toBe(1);
    expect(week.incompleteArrivals).toEqual([]);
  });
});
