import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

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
    // O Dono pediu a troca de senha: até trocar, o Usuário não acessa o resto do app.
    mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull().default(false),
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

/** O ID que o Canal dá ao anúncio de um Imóvel (no Airbnb, o número em /rooms/…). */
export const propertyListing = sqliteTable(
  "property_listing",
  {
    propertyId: integer("property_id")
      .notNull()
      .references(() => property.id),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channel.id),
    listingId: text("listing_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.propertyId, t.channelId] })],
);

// ---- Clientes, Desistência, Anotações e Modelos (Fase 3) ----

export const customer = sqliteTable(
  "customer",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    // Texto vazio = não informado. Datas em AAAA-MM-DD.
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    address: text("address").notNull().default(""),
    city: text("city").notNull().default(""),
    document: text("document").notNull().default(""),
    idCard: text("id_card").notNull().default(""), // RG
    birthDate: text("birth_date").notNull().default(""),
    nationality: text("nationality").notNull().default(""),
    maritalStatus: text("marital_status").notNull().default(""),
    occupation: text("occupation").notNull().default(""),
    howFound: text("how_found").notNull().default(""),
    preferences: text("preferences").notNull().default(""),
    pet: text("pet").notNull().default(""),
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
    // O código que o Canal dá à reserva (no Airbnb, HM…). Vazio = não informado.
    externalCode: text("external_code").notNull().default(""),
    carPlate: text("car_plate").notNull().default(""),
    carModel: text("car_model").notNull().default(""),
    // O Cliente alugou mas não vai se hospedar: fica fora da Lista de hóspedes e da contagem.
    customerNotStaying: integer("customer_not_staying", { mode: "boolean" }).notNull().default(false),
    grossAmountCents: integer("gross_amount_cents").notNull(),
    // O valor do mês de quem paga mensal, usado ao estender a estadia. 0 = não é mensal.
    monthlyAmountCents: integer("monthly_amount_cents").notNull().default(0),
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

// Parcela: quanto vence quando. Sem estado de "paga": isso se calcula pelos Lançamentos (ADR 0007).
export const installment = sqliteTable(
  "installment",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reservationId: integer("reservation_id")
      .notNull()
      .references(() => reservation.id, { onDelete: "cascade" }),
    dueDate: text("due_date").notNull(), // AAAA-MM-DD
    amountCents: integer("amount_cents").notNull(),
  },
  (t) => [index("installment_reservation").on(t.reservationId, t.dueDate)],
);

// Acompanhante: existe só dentro de uma Reserva (ADR 0006).
export const companion = sqliteTable(
  "companion",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reservationId: integer("reservation_id")
      .notNull()
      .references(() => reservation.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    document: text("document").notNull().default(""),
    birthDate: text("birth_date").notNull().default(""),
  },
  (t) => [index("companion_reservation").on(t.reservationId)],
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
    system: text("system", { enum: ["rent", "platform_fee", "refund", "extra"] }),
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

// ---- Ficha do imóvel e Fotos ----

// Uma por Imóvel, criada na primeira vez que algo é preenchido. Texto vazio e número nulo = não informado.
export const propertySheet = sqliteTable("property_sheet", {
  propertyId: integer("property_id")
    .primaryKey()
    .references(() => property.id),
  propertyType: text("property_type").notNull().default(""),
  address: text("address").notNull().default(""),
  maxGuests: integer("max_guests"),
  bedrooms: integer("bedrooms"),
  beds: integer("beds"),
  bathrooms: real("bathrooms"), // aceita meio (lavabo)
  bedsDetail: text("beds_detail").notNull().default(""),
  description: text("description").notNull().default(""),
  houseGuide: text("house_guide").notNull().default(""),
  houseRules: text("house_rules").notNull().default(""),
  arrival: text("arrival").notNull().default(""),
  departure: text("departure").notNull().default(""),
  parking: text("parking").notNull().default(""),
  neighborhood: text("neighborhood").notNull().default(""),
  wifiName: text("wifi_name").notNull().default(""),
  wifiPassword: text("wifi_password").notNull().default(""),
  lockCode: text("lock_code").notNull().default(""),
  keyLocation: text("key_location").notNull().default(""),
});

// Só o que foi marcado ou acrescentado. Item da lista pronta tem `key`; item acrescentado tem `customName` e `category`.
export const propertyAmenity = sqliteTable(
  "property_amenity",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    propertyId: integer("property_id")
      .notNull()
      .references(() => property.id),
    key: text("key"),
    customName: text("custom_name"),
    category: text("category"),
    status: text("status", { enum: ["yes", "no", "unknown"] }).notNull(),
    note: text("note").notNull().default(""),
  },
  (t) => [index("amenity_property").on(t.propertyId), uniqueIndex("amenity_property_key").on(t.propertyId, t.key)],
);

// O arquivo fica na pasta de fotos ao lado do banco (ADR 0005); aqui vai só o nome dele.
export const propertyPhoto = sqliteTable(
  "property_photo",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    propertyId: integer("property_id")
      .notNull()
      .references(() => property.id),
    file: text("file").notNull(),
    mime: text("mime").notNull(),
    caption: text("caption").notNull().default(""),
    cover: integer("cover", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("photo_property").on(t.propertyId)],
);

// ---- Esteira ----

export const pipelineStage = sqliteTable(
  "pipeline_stage",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    propertyId: integer("property_id")
      .notNull()
      .references(() => property.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    position: integer("position").notNull(),
    // Modelo de mensagem oferecido nos cartões desta Etapa.
    templateId: integer("template_id").references(() => messageTemplate.id, { onDelete: "set null" }),
  },
  (t) => [index("pipeline_stage_property").on(t.propertyId, t.position)],
);

export const pipelineTask = sqliteTable(
  "pipeline_task",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    stageId: integer("stage_id")
      .notNull()
      .references(() => pipelineStage.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    position: integer("position").notNull(),
  },
  (t) => [index("pipeline_task_stage").on(t.stageId, t.position)],
);

// Onde a Reserva está na esteira. Sem linha (ou sem Etapa), ela está na primeira.
export const pipelineCard = sqliteTable("pipeline_card", {
  reservationId: integer("reservation_id")
    .primaryKey()
    .references(() => reservation.id, { onDelete: "cascade" }),
  stageId: integer("stage_id").references(() => pipelineStage.id, { onDelete: "set null" }),
  closedAt: integer("closed_at", { mode: "timestamp" }),
});

export const pipelineTaskDone = sqliteTable(
  "pipeline_task_done",
  {
    reservationId: integer("reservation_id")
      .notNull()
      .references(() => reservation.id, { onDelete: "cascade" }),
    taskId: integer("task_id")
      .notNull()
      .references(() => pipelineTask.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.reservationId, t.taskId] })],
);

// Conexões do Claude (MCP). O banco guarda só o hash dos tokens, como nas sessões.
export const mcpConnection = sqliteTable("mcp_connection", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  level: text("level", { enum: ["read", "write"] }).notNull(),
  client: text("client").notNull(),
  accessHash: text("access_hash").notNull().unique(),
  accessExpiresAt: integer("access_expires_at", { mode: "timestamp" }).notNull(),
  refreshHash: text("refresh_hash").notNull().unique(),
  refreshExpiresAt: integer("refresh_expires_at", { mode: "timestamp" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  lastUsedAt: integer("last_used_at", { mode: "timestamp" }),
});

// Código de autorização: vale poucos minutos e uma única troca.
export const mcpCode = sqliteTable("mcp_code", {
  id: text("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  level: text("level", { enum: ["read", "write"] }).notNull(),
  client: text("client").notNull(),
  clientId: text("client_id").notNull(),
  redirectUri: text("redirect_uri").notNull(),
  challenge: text("challenge").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
});
