import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// Pares chave/valor do próprio app (contador de inícios, versão do esquema de dados etc.).
// As tabelas do domínio (imóveis, reservas...) entram a partir da Fase 1 e 2.
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---- Acesso (Fase 1) ----

export const user = sqliteTable(
  "user",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    email: text("email").notNull(), // sempre minúsculo, sem espaços
    passwordHash: text("password_hash").notNull(),
    role: text("role", { enum: ["owner", "manager", "staff"] }).notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [uniqueIndex("user_email_unique").on(t.email)],
);

// O id é o hash do token do cookie; o token em si nunca vai para o banco.
export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
});

// Convite de um novo usuário e recuperação de senha usam o mesmo mecanismo: link com token de uso único.
export const accessToken = sqliteTable(
  "access_token",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    type: text("type", { enum: ["invitation", "recovery"] }).notNull(),
    tokenHash: text("token_hash").notNull(),
    email: text("email").notNull(),
    role: text("role", { enum: ["owner", "manager", "staff"] }), // só no convite
    userId: integer("user_id").references(() => user.id, { onDelete: "cascade" }), // só na recuperação
    createdById: integer("created_by_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    usedAt: integer("used_at", { mode: "timestamp" }),
  },
  (t) => [uniqueIndex("token_access_hash_unique").on(t.tokenHash), index("token_access_email").on(t.email)],
);

export const loginAttempt = sqliteTable(
  "login_attempt",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    key: text("key").notNull(), // e-mail normalizado
    attemptedAt: integer("attempted_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("attempt_login_key").on(t.key, t.attemptedAt)],
);

// ---- Imóveis, calendário e Reservas (Fase 2) ----
// Datas de estadia são texto AAAA-MM-DD (sem hora nem fuso); dinheiro é inteiro em centavos.

export const property = sqliteTable("property", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  defaultCheckinTime: text("default_checkin_time").notNull().default("15:00"),
  defaultCheckoutTime: text("default_checkout_time").notNull().default("11:00"),
  basePriceCents: integer("base_price_cents").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

export const channel = sqliteTable(
  "channel",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    /** Chave de CHANNEL_ICONS. */
    icon: text("icon").notNull().default("handshake"),
    /** Desativado: não aparece para novas reservas em imóvel nenhum. */
    active: integer("active", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [uniqueIndex("channel_name_unique").on(t.name)],
);

/** Canais que um Imóvel não usa. Guarda a exceção, para um canal novo valer em todos. */
export const propertyDisabledChannel = sqliteTable(
  "property_disabled_channel",
  {
    propertyId: integer("property_id")
      .notNull()
      .references(() => property.id),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channel.id),
  },
  (t) => [primaryKey({ columns: [t.propertyId, t.channelId] })],
);

// ---- Clientes, Desistência, Anotações e Modelos (Fase 3) ----

export const customer = sqliteTable(
  "customer",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    contact: text("contact").notNull().default(""),
    document: text("document").notNull().default(""),
    remarks: text("remarks").notNull().default(""),
    doNotAcceptAgain: integer("do_not_accept_again", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("customer_name").on(t.name)],
);

export const reservation = sqliteTable(
  "reservation",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    propertyId: integer("property_id")
      .notNull()
      .references(() => property.id),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channel.id),
    // Opcional: uma Reserva pode existir sem Cliente.
    customerId: integer("customer_id").references(() => customer.id),
    checkIn: text("check_in").notNull(),
    checkOut: text("check_out").notNull(),
    guests: integer("guests").notNull(),
    grossAmountCents: integer("gross_amount_cents").notNull(),
    // "Concluída" não é gravada: deriva da data de saída.
    state: text("state", { enum: ["confirmed", "cancelled"] }).notNull().default("confirmed"),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    // Quando foi registrada a Desistência (momento do lançamento).
    cancelledAt: integer("cancelled_at", { mode: "timestamp" }),
    // Desistência: quem desistiu, em que dia (AAAA-MM-DD) e quanto foi retido. Só preenchidos quando cancelada.
    cancelledBy: text("cancelled_by", { enum: ["guest", "host", "platform"] }),
    cancellationDate: text("cancellation_date"),
    retainedAmountCents: integer("retained_amount_cents").notNull().default(0),
  },
  (t) => [index("reservation_property_check_in").on(t.propertyId, t.checkIn), index("reservation_customer").on(t.customerId)],
);

export const note = sqliteTable(
  "note",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reservationId: integer("reservation_id")
      .notNull()
      .references(() => reservation.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    authorId: integer("author_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("note_reservation").on(t.reservationId, t.createdAt)],
);

export const messageTemplate = sqliteTable(
  "message_template",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    propertyId: integer("property_id")
      .notNull()
      .references(() => property.id),
    title: text("title").notNull(),
    text: text("text").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("template_message_property").on(t.propertyId)],
);

export const block = sqliteTable(
  "block",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    propertyId: integer("property_id")
      .notNull()
      .references(() => property.id),
    start: text("start").notNull(),
    end: text("end").notNull(), // exclusivo, como a saída de uma Reserva
    reason: text("reason").notNull().default(""),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("block_property_start").on(t.propertyId, t.start)],
);

export const priceAdjustment = sqliteTable(
  "price_adjustment",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    propertyId: integer("property_id")
      .notNull()
      .references(() => property.id),
    start: text("start").notNull(),
    end: text("end").notNull(), // exclusivo
    priceCents: integer("price_cents").notNull(),
    minimumStay: integer("minimum_stay"),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("adjustment_property_start").on(t.propertyId, t.start)],
);

// Regras de preço por dia da semana. A regra é só a identidade; cada mudança é uma versão com vigência ("a partir de").
export const priceRule = sqliteTable(
  "price_rule",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    propertyId: integer("property_id")
      .notNull()
      .references(() => property.id),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("price_rule_property").on(t.propertyId)],
);

export const priceRuleVersion = sqliteTable(
  "price_rule_version",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ruleId: integer("rule_id")
      .notNull()
      .references(() => priceRule.id, { onDelete: "cascade" }),
    effectiveFrom: text("effective_from").notNull(), // AAAA-MM-DD
    // A regra deixa de valer a partir de effectiveFrom.
    ended: integer("ended", { mode: "boolean" }).notNull().default(false),
    // Dias da semana em bits: bit 0 = domingo ... bit 6 = sábado.
    weekdays: integer("weekdays").notNull(),
    kind: text("kind", { enum: ["percent", "fixed"] }).notNull(),
    // Porcentagem inteira (pode ser negativa) ou preço da noite em centavos.
    value: integer("value").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("price_rule_version_rule").on(t.ruleId, t.effectiveFrom)],
);

// Quais Imóveis cada Usuário com Papel Equipe pode ver.
export const userProperty = sqliteTable(
  "user_property",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    propertyId: integer("property_id")
      .notNull()
      .references(() => property.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("user_property_unique").on(t.userId, t.propertyId)],
);

// ---- Financeiro (Fase 4) ----

export const category = sqliteTable(
  "category",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    // O sentido de um Lançamento vem da categoria, por isso ele não muda depois de criada.
    direction: text("direction", { enum: ["in", "out"] }).notNull(),
    // Categorias que as contas conhecem: podem mudar de nome, mas não podem ser removidas.
    system: text("system", { enum: ["rent", "platform_fee", "refund"] }),
  },
  (t) => [uniqueIndex("category_direction_name_unique").on(t.direction, t.name), uniqueIndex("category_system_unique").on(t.system)],
);

// Lançamento: dinheiro que entrou ou saiu, na data em que isso aconteceu (ADR 0003).
export const ledgerEntry = sqliteTable(
  "ledger_entry",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(), // AAAA-MM-DD
    amountCents: integer("amount_cents").notNull(), // sempre positivo
    categoryId: integer("category_id")
      .notNull()
      .references(() => category.id),
    // Sem imóvel, o lançamento é "geral". Com reserva, o imóvel é sempre o dela.
    propertyId: integer("property_id").references(() => property.id),
    reservationId: integer("reservation_id").references(() => reservation.id),
    note: text("note").notNull().default(""),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("ledger_entry_date").on(t.date), index("ledger_entry_reservation").on(t.reservationId)],
);
