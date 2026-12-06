// Roda uma vez quando o servidor sobe, antes de aceitar requisições.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getDb } = await import("./db/client");
  const { applyMigrations, recordStart } = await import("./db/migrate");
  const db = getDb();
  applyMigrations(db);
  recordStart(db);
}
