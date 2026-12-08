import { createDb, type Db } from "@/db/client";
import { applyMigrations } from "@/db/migrate";
import { user } from "@/db/schema";
import type { Role } from "@/lib/access/policies";
import * as calendar from "@/lib/calendar/service";

// Cenário comum dos testes de serviço: banco em memória, um usuário de cada Papel e dois imóveis.

export type Scenario = {
  db: Db;
  owner: calendar.Actor;
  manager: calendar.Actor;
  staff: calendar.Actor;
  houseId: number;
  apartmentId: number;
};

export function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error("esperava ok: " + JSON.stringify(r));
  return r as Extract<T, { ok: true }>;
}

export function newScenario(): Scenario {
  const db = createDb(":memory:");
  applyMigrations(db);
  const makeUser = (role: Role): calendar.Actor => {
    const u = db.insert(user).values({ name: `User ${role}`, email: `${role}@x.com`, passwordHash: "x", role, createdAt: new Date() }).returning().get();
    return { id: u.id, role };
  };
  const owner = makeUser("owner");
  const manager = makeUser("manager");
  const staff = makeUser("staff");
  const houseId = ok(calendar.createProperty(db, owner, { name: "Casa da Praia", checkinTime: "15:00", checkoutTime: "11:00", basePriceCents: 30000 })).id;
  const apartmentId = ok(calendar.createProperty(db, owner, { name: "Apartamento", checkinTime: "14:00", checkoutTime: "10:00", basePriceCents: 20000 })).id;
  return { db, owner, manager, staff, houseId, apartmentId };
}

export const baseReservation = (propertyId: number, checkIn: string, checkOut: string, extra: Partial<calendar.ReservationData> = {}): calendar.ReservationData => ({
  propertyId,
  channelId: 1,
  checkIn,
  checkOut,
  guests: 2,
  grossAmountCents: null,
  ...extra,
});

export const dataCustomer = (name: string, extra: Partial<import("@/lib/customers/service").CustomerData> = {}) => ({
  name,
  phone: "(11) 99999-0000",
  email: "",
  address: "",
  city: "",
  document: "123.456.789-09",
  idCard: "",
  birthDate: "",
  nationality: "",
  maritalStatus: "",
  occupation: "",
  howFound: "",
  preferences: "",
  pet: "",
  remarks: "Chega tarde",
  doNotAcceptAgain: false,
  ...extra,
});
