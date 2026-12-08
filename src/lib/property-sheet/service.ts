import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { propertyAmenity, propertySheet } from "@/db/schema";
import { can } from "@/lib/access/policies";
import { invalid, listProperties, noPermission, notFound, type Actor, type Failure, type VisibleProperty } from "@/lib/calendar/service";
import { AMENITY_CATEGORIES, AMENITY_STATUSES, CATALOG_KEYS, isCategory, type AmenityStatus } from "@/lib/domain/amenities";
import { EMPTY_SHEET, validateSheet, type Amenity, type SheetInfo } from "@/lib/domain/property-sheet";

// Ficha do imóvel e Comodidades. Segue o recurso "property": só o Dono escreve; Gestor e Equipe liberada leem tudo,
// inclusive senhas e códigos, porque quem opera o imóvel precisa deles.

const MAX_AMENITY_NAME = 60;
const MAX_NOTE = 200;

/** O Imóvel que o ator enxerga; o Dono também abre a ficha de um desativado. */
export function sheetProperty(db: Db, actor: Actor, id: number): VisibleProperty | null {
  return listProperties(db, actor, { includeInactive: can(actor.role, "property", "write") }).find((p) => p.id === id) ?? null;
}

function listAmenities(db: Db, propertyId: number): Amenity[] {
  const rows = db.select().from(propertyAmenity).where(eq(propertyAmenity.propertyId, propertyId)).orderBy(asc(propertyAmenity.id)).all();
  const marked = new Map(rows.filter((r) => r.key).map((r) => [r.key as string, r]));
  return AMENITY_CATEGORIES.flatMap((c) => [
    ...Object.entries(c.items).map(([key, name]): Amenity => {
      const row = marked.get(key);
      return { key, id: row?.id ?? null, category: c.key, name, status: row?.status ?? "unknown", note: row?.note ?? "" };
    }),
    ...rows.filter((r) => !r.key && r.category === c.key).map((r): Amenity => ({ key: null, id: r.id, category: c.key, name: r.customName ?? "", status: r.status, note: r.note })),
  ]);
}

export function getSheet(db: Db, actor: Actor, propertyId: number): { ok: true; property: VisibleProperty; info: SheetInfo; amenities: Amenity[] } | Failure {
  const property = sheetProperty(db, actor, propertyId);
  if (!property) return notFound("Imóvel");
  const row = db.select().from(propertySheet).where(eq(propertySheet.propertyId, propertyId)).get();
  // A linha tem uma coluna a mais (o imóvel); copia só os campos da ficha.
  const info = row ? (Object.fromEntries((Object.keys(EMPTY_SHEET) as (keyof SheetInfo)[]).map((k) => [k, row[k]])) as SheetInfo) : EMPTY_SHEET;
  return { ok: true, property, info, amenities: listAmenities(db, propertyId) };
}

/** Grava só os campos enviados; os outros ficam como estão. */
export function updateSheet(db: Db, actor: Actor, propertyId: number, data: Partial<SheetInfo>): { ok: true } | Failure {
  if (!can(actor.role, "property", "write")) return noPermission;
  if (!sheetProperty(db, actor, propertyId)) return notFound("Imóvel");
  const clean = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === "string" ? v.replaceAll("\r\n", "\n").trim() : v])) as Partial<SheetInfo>;
  const error = validateSheet(clean);
  if (error) return invalid(error);
  if (Object.keys(clean).length === 0) return { ok: true };
  db.insert(propertySheet)
    .values({ propertyId, ...clean })
    .onConflictDoUpdate({ target: propertySheet.propertyId, set: clean })
    .run();
  return { ok: true };
}

export type AmenityMark = { key: string | null; id: number | null; status: string; note: string };

const isStatus = (s: string): s is AmenityStatus => (AMENITY_STATUSES as readonly string[]).includes(s);

/** Grava as marcações. Item da lista sem marcação nem observação deixa de existir no banco. */
export function saveAmenities(db: Db, actor: Actor, propertyId: number, marks: AmenityMark[]): { ok: true } | Failure {
  if (!can(actor.role, "property", "write")) return noPermission;
  if (!sheetProperty(db, actor, propertyId)) return notFound("Imóvel");
  for (const m of marks) {
    if (!isStatus(m.status)) return invalid("Marcação de comodidade inválida.");
    if (m.key !== null && !CATALOG_KEYS.has(m.key)) return invalid("Comodidade desconhecida.");
    if (m.note.trim().length > MAX_NOTE) return invalid(`A observação pode ter no máximo ${MAX_NOTE} caracteres.`);
  }
  db.transaction((tx) => {
    for (const m of marks) {
      const status = m.status as AmenityStatus;
      const note = m.note.trim();
      if (m.key === null) {
        if (m.id !== null) tx.update(propertyAmenity).set({ status, note }).where(and(eq(propertyAmenity.id, m.id), eq(propertyAmenity.propertyId, propertyId))).run();
      } else if (status === "unknown" && !note) {
        tx.delete(propertyAmenity).where(and(eq(propertyAmenity.propertyId, propertyId), eq(propertyAmenity.key, m.key))).run();
      } else {
        tx.insert(propertyAmenity)
          .values({ propertyId, key: m.key, status, note })
          .onConflictDoUpdate({ target: [propertyAmenity.propertyId, propertyAmenity.key], set: { status, note } })
          .run();
      }
    }
  });
  return { ok: true };
}

export function addAmenity(db: Db, actor: Actor, propertyId: number, d: { category: string; name: string; note: string }): { ok: true } | Failure {
  if (!can(actor.role, "property", "write")) return noPermission;
  if (!sheetProperty(db, actor, propertyId)) return notFound("Imóvel");
  const name = d.name.trim();
  const note = d.note.trim();
  const category = d.category;
  if (!isCategory(category)) return invalid("Escolha uma categoria.");
  if (!name) return invalid("Dê um nome à comodidade.");
  if (name.length > MAX_AMENITY_NAME) return invalid(`O nome pode ter no máximo ${MAX_AMENITY_NAME} caracteres.`);
  if (note.length > MAX_NOTE) return invalid(`A observação pode ter no máximo ${MAX_NOTE} caracteres.`);
  if (listAmenities(db, propertyId).some((a) => a.name.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"))) return invalid(`“${name}” já está na lista.`);
  db.insert(propertyAmenity).values({ propertyId, customName: name, category, status: "yes", note }).run();
  return { ok: true };
}

/** Só tira da lista o que foi acrescentado; item da lista pronta se desmarca. */
export function removeAmenity(db: Db, actor: Actor, id: number): { ok: true } | Failure {
  if (!can(actor.role, "property", "write")) return noPermission;
  const row = db.select().from(propertyAmenity).where(eq(propertyAmenity.id, id)).get();
  if (!row || row.key !== null || !sheetProperty(db, actor, row.propertyId)) return notFound("Comodidade");
  db.delete(propertyAmenity).where(eq(propertyAmenity.id, id)).run();
  return { ok: true };
}
