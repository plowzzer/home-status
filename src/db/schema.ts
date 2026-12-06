import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// Pares chave/valor do próprio app (contador de inícios, versão do esquema de dados etc.).
// As tabelas do domínio (imóveis, reservas...) entram a partir da Fase 1 e 2.
export const configuracao = sqliteTable("configuracao", {
  chave: text("chave").primaryKey(),
  valor: text("valor").notNull(),
  atualizadoEm: integer("atualizado_em", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---- Acesso (Fase 1) ----

export const usuario = sqliteTable(
  "usuario",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    nome: text("nome").notNull(),
    email: text("email").notNull(), // sempre minúsculo, sem espaços
    senhaHash: text("senha_hash").notNull(),
    papel: text("papel", { enum: ["dono", "gestor", "equipe"] }).notNull(),
    ativo: integer("ativo", { mode: "boolean" }).notNull().default(true),
    criadoEm: integer("criado_em", { mode: "timestamp" }).notNull(),
  },
  (t) => [uniqueIndex("usuario_email_unico").on(t.email)],
);

// O id é o hash do token do cookie; o token em si nunca vai para o banco.
export const sessao = sqliteTable("sessao", {
  id: text("id").primaryKey(),
  usuarioId: integer("usuario_id")
    .notNull()
    .references(() => usuario.id, { onDelete: "cascade" }),
  criadaEm: integer("criada_em", { mode: "timestamp" }).notNull(),
  expiraEm: integer("expira_em", { mode: "timestamp" }).notNull(),
});

// Convite de um novo usuário e recuperação de senha usam o mesmo mecanismo: link com token de uso único.
export const tokenAcesso = sqliteTable(
  "token_acesso",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    tipo: text("tipo", { enum: ["convite", "recuperacao"] }).notNull(),
    tokenHash: text("token_hash").notNull(),
    email: text("email").notNull(),
    papel: text("papel", { enum: ["dono", "gestor", "equipe"] }), // só no convite
    usuarioId: integer("usuario_id").references(() => usuario.id, { onDelete: "cascade" }), // só na recuperação
    criadoPorId: integer("criado_por_id").references(() => usuario.id, { onDelete: "set null" }),
    criadoEm: integer("criado_em", { mode: "timestamp" }).notNull(),
    expiraEm: integer("expira_em", { mode: "timestamp" }).notNull(),
    usadoEm: integer("usado_em", { mode: "timestamp" }),
  },
  (t) => [uniqueIndex("token_acesso_hash_unico").on(t.tokenHash), index("token_acesso_email").on(t.email)],
);

export const tentativaLogin = sqliteTable(
  "tentativa_login",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    chave: text("chave").notNull(), // e-mail normalizado
    em: integer("em", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("tentativa_login_chave").on(t.chave, t.em)],
);
