// Cria (ou atualiza) o usuário de desenvolvimento no banco local: teste@teste.com / teste, com papel Dono.
// Uso: pnpm db:seed   (o banco precisa já ter sido migrado: suba `pnpm dev` uma vez antes).
// A senha "teste" é curta de propósito e só vale aqui: a tela exige 10 caracteres, este script não passa pela tela.
import Database from "better-sqlite3";
import { generateHash } from "../src/lib/access/password.ts";

if (process.env.NODE_ENV === "production") {
  console.error("Seed de desenvolvimento: recusado em produção.");
  process.exit(1);
}

const EMAIL = "teste@teste.com";
const PASSWORD = "teste";
const path = process.env.DATABASE_PATH ?? "./data/app.db";

const sqlite = new Database(path, { fileMustExist: true });
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("busy_timeout = 5000");

if (!sqlite.prepare("select 1 from sqlite_master where type = 'table' and name = 'user'").get()) {
  console.error(`O banco ${path} ainda não tem a tabela user. Suba o app uma vez (pnpm dev) para aplicar as migrações.`);
  process.exit(1);
}

const hash = await generateHash(PASSWORD);
const existing = sqlite.prepare("select id from user where email = ?").get(EMAIL) as { id: number } | undefined;
if (existing) {
  sqlite.prepare("update user set password_hash = ?, role = 'owner', active = 1 where id = ?").run(hash, existing.id);
  console.log(`Usuário ${EMAIL} já existia: senha redefinida para "${PASSWORD}" (papel Dono, ativo).`);
} else {
  sqlite
    .prepare("insert into user (name, email, password_hash, role, active, created_at) values (?, ?, ?, 'owner', 1, ?)")
    .run("Teste", EMAIL, hash, Math.floor(Date.now() / 1000));
  console.log(`Usuário ${EMAIL} criado com a senha "${PASSWORD}" (papel Dono).`);
}
sqlite.close();
