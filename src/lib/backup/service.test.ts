import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buffer } from "node:stream/consumers";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/db/client";
import { propertyPhoto, session, settings, user } from "@/db/schema";
import * as calendar from "@/lib/calendar/service";
import { baseReservation, newScenario, ok, type Scenario } from "@/lib/testing/helpers";
import { createBackup, restoreBackup, SAFETY_COPY } from "./service";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "teste-backup-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** Uma instalação com banco em arquivo e pasta de fotos, como no servidor. */
function installation(name: string): Scenario & { photos: string; data: string } {
  const data = join(root, name);
  const photos = join(data, "photos");
  mkdirSync(photos, { recursive: true });
  const memory = newScenario();
  const path = join(data, "app.db");
  memory.db.$client.prepare("vacuum into ?").run(path);
  return { ...memory, db: createDb(path), photos, data };
}

function addPhoto(db: Db, photos: string, propertyId: number, file: string, content: string) {
  writeFileSync(join(photos, file), content);
  db.insert(propertyPhoto).values({ propertyId, file, mime: "image/jpeg", createdAt: new Date() }).run();
}

async function exportTo(db: Db, photos: string): Promise<string> {
  const path = join(root, "backup.tar.gz");
  writeFileSync(path, await buffer(createBackup(db, photos)));
  return path;
}

const dump = (db: Db, table: string) => db.$client.prepare(`select * from ${table} order by 1`).all();

describe("backup", () => {
  it("leva tudo para outra instalação: dados e fotos", async () => {
    const source = installation("origem");
    ok(calendar.createReservation(source.db, source.owner, baseReservation(source.houseId, "2027-01-10", "2027-01-15", { grossAmountCents: 100000 })));
    addPhoto(source.db, source.photos, source.houseId, "a1.jpg", "bytes-da-foto".repeat(200));

    const target = installation("destino");
    addPhoto(target.db, target.photos, target.houseId, "velha.jpg", "some");
    target.db.insert(settings).values({ key: "session_secret", value: "segredo-do-destino" }).run();
    target.db.insert(session).values({ id: "abc", userId: target.owner.id, createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }).run();

    expect(await restoreBackup(target.db, await exportTo(source.db, source.photos), target.photos)).toEqual({ ok: true });

    for (const table of ["user", "property", "reservation", "property_photo", "channel", "category"]) expect(dump(target.db, table)).toEqual(dump(source.db, table));
    expect(readdirSync(target.photos)).toEqual(["a1.jpg"]);
    expect(readFileSync(join(target.photos, "a1.jpg"), "utf8")).toBe("bytes-da-foto".repeat(200));
    // As sessões caem; o segredo é o desta instalação.
    expect(dump(target.db, "session")).toEqual([]);
    expect(target.db.select().from(settings).all().find((s) => s.key === "session_secret")?.value).toBe("segredo-do-destino");
    // Sobrou só a cópia de segurança, sem pastas temporárias.
    expect(readdirSync(target.data).filter((n) => !n.startsWith("app.db")).sort()).toEqual([SAFETY_COPY, "photos"]);
    expect(target.db.$client.pragma("foreign_keys", { simple: true })).toBe(1);
  });

  it("não leva sessões, links nem o segredo, e abre com o tar do sistema", async () => {
    const source = installation("origem");
    source.db.insert(settings).values({ key: "session_secret", value: "SEGREDO-QUE-NAO-PODE-SAIR" }).run();
    source.db.insert(session).values({ id: "SESSAO-QUE-NAO-PODE-SAIR", userId: source.owner.id, createdAt: new Date(), expiresAt: new Date() }).run();
    const path = await exportTo(source.db, source.photos);
    const out = join(root, "aberto");
    mkdirSync(out);
    execFileSync("tar", ["-xzf", path, "-C", out]);
    const bytes = readFileSync(join(out, "app.db")).toString("latin1");
    expect(bytes).not.toContain("SEGREDO-QUE-NAO-PODE-SAIR");
    expect(bytes).not.toContain("SESSAO-QUE-NAO-PODE-SAIR");
  });

  it("recusa um arquivo que não é backup, sem mexer nos dados", async () => {
    const target = installation("destino");
    const before = dump(target.db, "user");
    const path = join(root, "lixo.tar.gz");
    for (const content of [Buffer.from("não é gzip"), gzipSync("não é tar"), gzipSync(Buffer.alloc(1024))]) {
      writeFileSync(path, content);
      expect((await restoreBackup(target.db, path, target.photos)).ok).toBe(false);
    }
    expect(dump(target.db, "user")).toEqual(before);
  });

  it("um backup recusado na hora de gravar deixa as fotos como estavam", async () => {
    const source = installation("origem");
    addPhoto(source.db, source.photos, source.houseId, "nova.jpg", "nova");
    source.db.$client.pragma("foreign_keys = OFF");
    source.db.$client.exec("update property_photo set property_id = 999");
    const target = installation("destino");
    addPhoto(target.db, target.photos, target.houseId, "atual.jpg", "atual");

    const r = await restoreBackup(target.db, await exportTo(source.db, source.photos), target.photos);
    expect(r.ok ? "" : r.message).toMatch(/não existem/);
    expect(readdirSync(target.photos)).toEqual(["atual.jpg"]);
  });

  it("uma falha ao preparar a pasta não trava as importações seguintes", async () => {
    const target = installation("destino");
    const path = await exportTo(target.db, target.photos);
    writeFileSync(join(root, "arquivo"), "");
    await expect(restoreBackup(target.db, path, join(root, "arquivo", "photos"))).rejects.toThrow();
    expect(await restoreBackup(target.db, path, target.photos)).toEqual({ ok: true });
  });

  it("recusa um backup cortado pela metade", async () => {
    const source = installation("origem");
    const whole = readFileSync(await exportTo(source.db, source.photos));
    const path = join(root, "cortado.tar.gz");
    writeFileSync(path, whole.subarray(0, whole.length / 2));
    expect((await restoreBackup(source.db, path, source.photos)).ok).toBe(false);
  });

  it("recusa backup sem Dono ativo, de versão mais nova ou com nome de foto perigoso", async () => {
    const cases: [string, (db: Db) => void, RegExp][] = [
      ["sem-dono", (db) => void db.update(user).set({ active: false }).run(), /Dono ativo/],
      ["mais-novo", (db) => void db.$client.exec("insert into __drizzle_migrations (hash, created_at) values ('futura', 9999999999999)"), /versão mais nova/],
      ["foto", (db) => void db.insert(propertyPhoto).values({ propertyId: 1, file: "../app.db", mime: "image/jpeg", createdAt: new Date() }).run(), /nome inválido/],
    ];
    const target = installation("destino");
    const before = dump(target.db, "user");
    for (const [name, damage, message] of cases) {
      const source = installation(name);
      damage(source.db);
      const r = await restoreBackup(target.db, await exportTo(source.db, source.photos), target.photos);
      expect(r.ok ? "" : r.message).toMatch(message);
    }
    expect(dump(target.db, "user")).toEqual(before);
  });
});
