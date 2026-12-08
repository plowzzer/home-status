import { asc, desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { propertyPhoto } from "@/db/schema";
import { can } from "@/lib/access/policies";
import { invalid, noPermission, notFound, type Actor, type Failure } from "@/lib/calendar/service";
import { sheetProperty } from "@/lib/property-sheet/service";
import { MAX_CAPTION, MAX_PHOTO_BYTES, PHOTO_TOO_BIG } from "./limits";
import { photosDir, readPhotoFile, removePhotoFile, writePhotoFile } from "./storage";

// Fotos de um Imóvel. Mesmo acesso da Ficha: só o Dono escreve; quem vê o imóvel vê as fotos.

export type Photo = { id: number; caption: string; cover: boolean };

/** O tipo vem dos primeiros bytes do arquivo, nunca do nome nem do que o navegador declarou. */
function sniff(b: Uint8Array): { mime: string; extension: string } | null {
  const starts = (offset: number, ...bytes: number[]) => bytes.every((v, i) => b[offset + i] === v);
  if (starts(0, 0xff, 0xd8, 0xff)) return { mime: "image/jpeg", extension: "jpg" };
  if (starts(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { mime: "image/png", extension: "png" };
  if (starts(0, 0x52, 0x49, 0x46, 0x46) && starts(8, 0x57, 0x45, 0x42, 0x50)) return { mime: "image/webp", extension: "webp" };
  return null;
}

/** As fotos do imóvel, a capa primeiro. Sem capa escolhida, a mais antiga é a capa. */
function rowsOf(db: Db, propertyId: number) {
  return db.select().from(propertyPhoto).where(eq(propertyPhoto.propertyId, propertyId)).orderBy(desc(propertyPhoto.cover), asc(propertyPhoto.id)).all();
}

export function listPhotos(db: Db, actor: Actor, propertyId: number): Photo[] {
  if (!sheetProperty(db, actor, propertyId)) return [];
  return rowsOf(db, propertyId).map((p, i) => ({ id: p.id, caption: p.caption, cover: i === 0 }));
}

/** Imóvel → id da foto de capa, só dos imóveis que o ator enxerga. */
export function coversByProperty(db: Db, actor: Actor, propertyIds: number[]): Record<number, number> {
  return Object.fromEntries(
    propertyIds.flatMap((id) => {
      const cover = listPhotos(db, actor, id)[0];
      return cover ? [[id, cover.id]] : [];
    }),
  );
}

export function addPhoto(db: Db, actor: Actor, propertyId: number, bytes: Uint8Array, dir = photosDir(), now = new Date()): { ok: true; id: number } | Failure {
  if (!can(actor.role, "property", "write")) return noPermission;
  if (!sheetProperty(db, actor, propertyId)) return notFound("Imóvel");
  if (bytes.length > MAX_PHOTO_BYTES) return invalid(PHOTO_TOO_BIG);
  const type = sniff(bytes);
  if (!type) return invalid("Use uma foto JPG, PNG ou WebP.");
  const file = writePhotoFile(dir, bytes, type.extension);
  try {
    const row = db.insert(propertyPhoto).values({ propertyId, file, mime: type.mime, createdAt: now }).returning().get();
    return { ok: true, id: row.id };
  } catch (error) {
    removePhotoFile(dir, file); // não deixa arquivo sem registro
    throw error;
  }
}

function visiblePhoto(db: Db, actor: Actor, id: number) {
  const row = db.select().from(propertyPhoto).where(eq(propertyPhoto.id, id)).get();
  return row && sheetProperty(db, actor, row.propertyId) ? row : null;
}

export function readPhoto(db: Db, actor: Actor, id: number, dir = photosDir()): { mime: string; file: string; bytes: Uint8Array<ArrayBuffer> } | null {
  const row = visiblePhoto(db, actor, id);
  if (!row) return null;
  const bytes = readPhotoFile(dir, row.file);
  return bytes ? { mime: row.mime, file: row.file, bytes } : null;
}

export function updatePhoto(db: Db, actor: Actor, id: number, d: { caption: string; cover: boolean }): { ok: true } | Failure {
  if (!can(actor.role, "property", "write")) return noPermission;
  const row = visiblePhoto(db, actor, id);
  if (!row) return notFound("Foto");
  const caption = d.caption.trim();
  if (caption.length > MAX_CAPTION) return invalid(`A legenda pode ter no máximo ${MAX_CAPTION} caracteres.`);
  db.transaction((tx) => {
    if (d.cover) tx.update(propertyPhoto).set({ cover: false }).where(eq(propertyPhoto.propertyId, row.propertyId)).run();
    tx.update(propertyPhoto).set({ caption, cover: d.cover || row.cover }).where(eq(propertyPhoto.id, id)).run();
  });
  return { ok: true };
}

export function removePhoto(db: Db, actor: Actor, id: number, dir = photosDir()): { ok: true } | Failure {
  if (!can(actor.role, "property", "write")) return noPermission;
  const row = visiblePhoto(db, actor, id);
  if (!row) return notFound("Foto");
  db.delete(propertyPhoto).where(eq(propertyPhoto.id, id)).run();
  removePhotoFile(dir, row.file);
  return { ok: true };
}
