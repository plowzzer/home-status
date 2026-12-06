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

// ---- Imóveis, calendário e Reservas (Fase 2) ----
// Datas de estadia são texto AAAA-MM-DD (sem hora nem fuso); dinheiro é inteiro em centavos.

export const imovel = sqliteTable("imovel", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nome: text("nome").notNull(),
  checkinPadrao: text("checkin_padrao").notNull().default("15:00"),
  checkoutPadrao: text("checkout_padrao").notNull().default("11:00"),
  precoBaseCentavos: integer("preco_base_centavos").notNull(),
  ativo: integer("ativo", { mode: "boolean" }).notNull().default(true),
  criadoEm: integer("criado_em", { mode: "timestamp" }).notNull(),
});

export const canal = sqliteTable(
  "canal",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    nome: text("nome").notNull(),
  },
  (t) => [uniqueIndex("canal_nome_unico").on(t.nome)],
);

export const reserva = sqliteTable(
  "reserva",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    imovelId: integer("imovel_id")
      .notNull()
      .references(() => imovel.id),
    canalId: integer("canal_id")
      .notNull()
      .references(() => canal.id),
    entrada: text("entrada").notNull(),
    saida: text("saida").notNull(),
    hospedes: integer("hospedes").notNull(),
    valorBrutoCentavos: integer("valor_bruto_centavos").notNull(),
    // "Concluída" não é gravada: deriva da data de saída.
    estado: text("estado", { enum: ["confirmada", "cancelada"] }).notNull().default("confirmada"),
    criadaEm: integer("criada_em", { mode: "timestamp" }).notNull(),
    canceladaEm: integer("cancelada_em", { mode: "timestamp" }),
  },
  (t) => [index("reserva_imovel_entrada").on(t.imovelId, t.entrada)],
);

export const bloqueio = sqliteTable(
  "bloqueio",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    imovelId: integer("imovel_id")
      .notNull()
      .references(() => imovel.id),
    inicio: text("inicio").notNull(),
    fim: text("fim").notNull(), // exclusivo, como a saída de uma Reserva
    motivo: text("motivo").notNull().default(""),
    criadoEm: integer("criado_em", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("bloqueio_imovel_inicio").on(t.imovelId, t.inicio)],
);

export const ajustePreco = sqliteTable(
  "ajuste_preco",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    imovelId: integer("imovel_id")
      .notNull()
      .references(() => imovel.id),
    inicio: text("inicio").notNull(),
    fim: text("fim").notNull(), // exclusivo
    precoCentavos: integer("preco_centavos").notNull(),
    estadiaMinima: integer("estadia_minima"),
    criadoEm: integer("criado_em", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("ajuste_imovel_inicio").on(t.imovelId, t.inicio)],
);

// Quais Imóveis cada Usuário com Papel Equipe pode ver.
export const usuarioImovel = sqliteTable(
  "usuario_imovel",
  {
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    imovelId: integer("imovel_id")
      .notNull()
      .references(() => imovel.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("usuario_imovel_unico").on(t.usuarioId, t.imovelId)],
);
