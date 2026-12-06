import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Pares chave/valor do próprio app (contador de inícios, versão do esquema de dados etc.).
// As tabelas do domínio (imóveis, reservas...) entram a partir da Fase 1 e 2.
export const configuracao = sqliteTable("configuracao", {
  chave: text("chave").primaryKey(),
  valor: text("valor").notNull(),
  atualizadoEm: integer("atualizado_em", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});
