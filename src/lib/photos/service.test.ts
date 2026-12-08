import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as calendar from "@/lib/calendar/service";
import { newScenario, ok, type Scenario } from "@/lib/testing/helpers";
import { MAX_PHOTO_BYTES } from "./limits";
import { addPhoto, coversByProperty, listPhotos, readPhoto, removePhoto, updatePhoto } from "./service";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

let s: Scenario;
let dir: string;
beforeEach(() => {
  s = newScenario();
  dir = mkdtempSync(join(tmpdir(), "photos-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const add = (bytes: Uint8Array = JPEG) => ok(addPhoto(s.db, s.owner, s.houseId, bytes, dir)).id;
const list = () => listPhotos(s.db, s.owner, s.houseId);

describe("fotos", () => {
  it("aceita JPG, PNG e WebP pelo conteúdo e devolve os mesmos bytes", () => {
    for (const [bytes, mime] of [[JPEG, "image/jpeg"], [PNG, "image/png"], [WEBP, "image/webp"]] as const) {
      const photo = readPhoto(s.db, s.owner, add(bytes), dir);
      expect(photo?.mime).toBe(mime);
      expect(photo?.bytes).toEqual(bytes);
    }
  });

  it("recusa o que não é foto e o que passa do tamanho, sem deixar arquivo", () => {
    expect(addPhoto(s.db, s.owner, s.houseId, new TextEncoder().encode("<svg onload=x>"), dir).ok).toBe(false);
    const big = new Uint8Array(MAX_PHOTO_BYTES + 1);
    big.set(JPEG);
    expect(addPhoto(s.db, s.owner, s.houseId, big, dir).ok).toBe(false);
    expect(readdirSync(dir)).toHaveLength(0);
  });

  it("a primeira é a capa até escolher outra; remover a capa passa para a mais antiga", () => {
    const [a, b, c] = [add(), add(), add()];
    expect(list().map((p) => [p.id, p.cover])).toEqual([[a, true], [b, false], [c, false]]);
    ok(updatePhoto(s.db, s.owner, c, { caption: " Suíte ", cover: true }));
    expect(list()[0]).toMatchObject({ id: c, cover: true, caption: "Suíte" });
    // Editar a legenda sem marcar "capa" não tira a capa.
    ok(updatePhoto(s.db, s.owner, c, { caption: "Suíte 2", cover: false }));
    expect(coversByProperty(s.db, s.owner, [s.houseId, s.apartmentId])).toEqual({ [s.houseId]: c });
    ok(removePhoto(s.db, s.owner, c, dir));
    expect(list()[0]).toMatchObject({ id: a, cover: true });
    expect(readdirSync(dir)).toHaveLength(2);
  });

  it("só o Dono escreve; Equipe só vê foto de imóvel liberado", () => {
    const id = add();
    for (const actor of [s.manager, s.staff]) {
      expect(addPhoto(s.db, actor, s.houseId, JPEG, dir)).toMatchObject({ reason: "no_permission" });
      expect(updatePhoto(s.db, actor, id, { caption: "x", cover: true })).toMatchObject({ reason: "no_permission" });
      expect(removePhoto(s.db, actor, id, dir)).toMatchObject({ reason: "no_permission" });
    }
    expect(readPhoto(s.db, s.manager, id, dir)).not.toBeNull();
    expect(readPhoto(s.db, s.staff, id, dir)).toBeNull();
    expect(listPhotos(s.db, s.staff, s.houseId)).toEqual([]);
    ok(calendar.setStaffProperties(s.db, s.owner, s.staff.id, [s.houseId]));
    expect(readPhoto(s.db, s.staff, id, dir)).not.toBeNull();
  });
});
