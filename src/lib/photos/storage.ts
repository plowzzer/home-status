import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";
import { databasePath } from "@/db/client";

// Os arquivos das Fotos, numa pasta ao lado do banco (no Docker, /data/photos). Ver ADR 0005.

export const photosDir = () => process.env.PHOTOS_DIR ?? join(/* turbopackIgnore: true */ dirname(databasePath()), "photos");

export function writePhotoFile(dir: string, bytes: Uint8Array, extension: string): string {
  mkdirSync(dir, { recursive: true });
  const file = `${randomUUID()}.${extension}`;
  writeFileSync(join(/* turbopackIgnore: true */ dir, file), bytes);
  return file;
}

export function readPhotoFile(dir: string, file: string): Uint8Array<ArrayBuffer> | null {
  try {
    return new Uint8Array(readFileSync(join(/* turbopackIgnore: true */ dir, file)));
  } catch {
    return null;
  }
}

export function removePhotoFile(dir: string, file: string): void {
  rmSync(join(/* turbopackIgnore: true */ dir, file), { force: true });
}
