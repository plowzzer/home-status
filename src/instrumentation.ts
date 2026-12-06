// Roda uma vez quando o servidor sobe, antes de aceitar requisições.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getDb } = await import("./db/client");
  const { aplicarMigracoes, registrarInicio } = await import("./db/migrar");
  const db = getDb();
  aplicarMigracoes(db);
  registrarInicio(db);
}
