import { createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";
import Database from "better-sqlite3";
import { createDb, type Db } from "@/db/client";
import { applyMigrations } from "@/db/migrate";
import { photosDir } from "@/lib/photos/storage";
import { packTar, TooBig, unpackTar } from "./tar";

// Backup: um .tar.gz com `app.db` (todas as informações) e `photos/` (ADR 0005), a mesma forma da pasta /data.

/** O que é desta instalação e deste momento: não entra no backup nem é trocado ao importar. */
const LOCAL_TABLES = ["session", "access_token", "login_attempt", "mcp_connection", "mcp_code"];
const LOCAL_SETTINGS = "('session_secret', 'starts')";

/** Teto do que se aceita importar. A exportação não tem teto, então ele fica bem acima de uma instalação real. */
export const MAX_BACKUP_BYTES = 32 * 1024 * 1024 * 1024;
/** Cópia dos dados de antes da última importação, para desfazer um engano. Fica ao lado do banco. */
export const SAFETY_COPY = "antes-de-importar.tar.gz";

const PHOTO_NAME = /^[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/;

type Sqlite = InstanceType<typeof Database>;

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

function photoFiles(sqlite: Sqlite): string[] {
  return (sqlite.prepare("select file from property_photo").all() as { file: string }[]).map((r) => r.file);
}

/** O backup dos dados atuais, como um fluxo de bytes. */
export function createBackup(db: Db, dir = photosDir()): Readable {
  const work = mkdtempSync(join(tmpdir(), "backup-"));
  const clean = () => rmSync(work, { recursive: true, force: true });
  try {
    const path = join(work, "app.db");
    db.$client.prepare("vacuum into ?").run(path); // cópia consistente, mesmo com o app em uso
    const copy = new Database(path);
    let photos: string[];
    try {
      for (const table of LOCAL_TABLES) copy.prepare(`delete from ${table}`).run();
      copy.prepare(`delete from settings where key in ${LOCAL_SETTINGS}`).run();
      copy.exec("vacuum"); // sem isto o que foi apagado continuaria legível dentro do arquivo
      photos = photoFiles(copy);
    } finally {
      copy.close();
    }
    const files = [{ name: "app.db", path }, ...photos.map((file) => ({ name: `photos/${file}`, path: join(dir, file) }))];
    const output = createGzip();
    pipeline(Readable.from(packTar(files)), output)
      .catch((error) => output.destroy(error))
      .finally(clean);
    return output;
  } catch (error) {
    clean();
    throw error;
  }
}

export type RestoreResult = { ok: true } | { ok: false; message: string };

class Refused extends Error {}

const migrationHashes = (sqlite: Sqlite) =>
  (sqlite.prepare("select hash from __drizzle_migrations order by created_at").all() as { hash: string }[]).map((r) => r.hash);

/** Confere o banco do backup e o traz para o esquema atual, sem tocar no banco em uso. */
function prepare(db: Db, path: string): void {
  if (!existsSync(path)) throw new Refused("O arquivo não é um backup deste sistema.");
  let incoming: Db | undefined;
  try {
    incoming = createDb(path);
    const sqlite = incoming.$client;
    sqlite.pragma("trusted_schema = OFF");
    const current = migrationHashes(db.$client);
    const found = migrationHashes(sqlite);
    if (found.length > current.length) throw new Refused("Este backup é de uma versão mais nova. Atualize o sistema antes de importar.");
    if (!found.length || found.some((hash, i) => hash !== current[i])) throw new Refused("O arquivo não é um backup deste sistema.");
    applyMigrations(incoming);
    if (!sqlite.prepare("select 1 from user where role = 'owner' and active = 1").get())
      throw new Refused("O backup não tem um Dono ativo: depois de importar, ninguém conseguiria administrar o sistema.");
    if (photoFiles(sqlite).some((file) => !PHOTO_NAME.test(file))) throw new Refused("O backup tem uma foto com nome inválido.");
  } catch (error) {
    if (error instanceof Refused) throw error;
    throw new Refused("O banco de dados dentro do backup está corrompido ou não é deste sistema.");
  } finally {
    incoming?.$client.close();
  }
}

/** Troca o conteúdo de todas as tabelas pelo do banco em `path`, numa transação só. */
function replaceData(sqlite: Sqlite, path: string): void {
  sqlite.prepare("attach database ? as incoming").run(path);
  // Só dá para desligar fora de uma transação. As referências são conferidas antes de confirmar.
  sqlite.pragma("foreign_keys = OFF");
  try {
    sqlite
      .transaction(() => {
        const tables = (
          sqlite.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name <> '__drizzle_migrations'").all() as { name: string }[]
        ).map((r) => r.name);
        // Os ids nunca voltam atrás: um número já usado aqui não passa a apontar para outra coisa.
        const sequences = sqlite.prepare("select name, seq from sqlite_sequence").all() as { name: string; seq: number }[];
        for (const table of tables) {
          const keep = table === "settings" ? ` where key not in ${LOCAL_SETTINGS}` : "";
          sqlite.prepare(`delete from main.${quote(table)}${keep}`).run();
          if (LOCAL_TABLES.includes(table)) continue;
          const columns = (sqlite.pragma(`main.table_info(${quote(table)})`) as { name: string }[]).map((c) => quote(c.name)).join(", ");
          sqlite.prepare(`insert into main.${quote(table)} (${columns}) select ${columns} from incoming.${quote(table)}${keep}`).run();
        }
        for (const { name, seq } of sequences) {
          const updated = sqlite.prepare("update sqlite_sequence set seq = max(seq, ?) where name = ?").run(seq, name).changes;
          if (!updated) sqlite.prepare("insert into sqlite_sequence (name, seq) values (?, ?)").run(name, seq);
        }
        if ((sqlite.pragma("main.foreign_key_check") as unknown[]).length) throw new Refused("O backup tem registros que apontam para dados que não existem.");
      })
      .immediate();
  } finally {
    sqlite.pragma("foreign_keys = ON");
    sqlite.prepare("detach database incoming").run();
  }
}

let restoring = false;

/**
 * Substitui todos os dados pelos do backup no arquivo `archive`. Ou entra tudo, ou nada muda. As sessões caem:
 * quem estava dentro precisa entrar de novo, com os usuários e senhas do backup.
 */
export async function restoreBackup(db: Db, archive: string, dir = photosDir()): Promise<RestoreResult> {
  if (restoring) return { ok: false, message: "Já há uma importação em andamento." };
  restoring = true;
  let work = "";
  try {
    const dataDir = dirname(dir);
    mkdirSync(dataDir, { recursive: true });
    // Ao lado das fotos atuais: no mesmo disco, trocar a pasta é só renomear.
    work = mkdtempSync(join(dataDir, "importando-"));
    const photos = join(work, "photos");
    mkdirSync(photos);
    const path = join(work, "app.db");
    const target = (name: string) => {
      if (name === "app.db") return path;
      const file = name.startsWith("photos/") ? name.slice("photos/".length) : "";
      return PHOTO_NAME.test(file) ? join(photos, file) : null;
    };
    try {
      await pipeline(createReadStream(archive), createGunzip(), (source) => unpackTar(source, target, MAX_BACKUP_BYTES));
    } catch (error) {
      if (error instanceof TooBig) return { ok: false, message: error.message };
      return { ok: false, message: "Não foi possível ler o arquivo. Envie o .tar.gz baixado em Exportar backup, sem alterações." };
    }
    prepare(db, path);

    const safety = join(work, SAFETY_COPY);
    await pipeline(createBackup(db, dir), createWriteStream(safety));
    renameSync(safety, join(dataDir, SAFETY_COPY));

    // As fotos trocam antes do banco: se qualquer um dos dois falhar, as anteriores voltam.
    const previous = join(work, "photos-anteriores");
    const hadPhotos = existsSync(dir);
    if (hadPhotos) renameSync(dir, previous);
    try {
      renameSync(photos, dir);
      replaceData(db.$client, path);
    } catch (error) {
      rmSync(dir, { recursive: true, force: true });
      if (hadPhotos) renameSync(previous, dir);
      throw error;
    }
    return { ok: true };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, message: error.message };
    throw error;
  } finally {
    restoring = false;
    if (work) rmSync(work, { recursive: true, force: true });
  }
}
