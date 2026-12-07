import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { channel, reservation } from "@/db/schema";
import { can } from "@/lib/access/policies";
import { invalid, listChannels, noPermission, notFound, type Actor, type Failure } from "@/lib/calendar/service";
import { stripAccents } from "@/lib/domain/search";

// Cadastro dos Canais. Quem só precisa da lista (formulário de reserva) usa listChannels do calendário.

const MAX_NAME_LENGTH = 60;

function nameError(db: Db, name: string, ignoreId?: number): string | null {
  if (!name) return "Informe o nome do canal.";
  if (name.length > MAX_NAME_LENGTH) return `O nome pode ter no máximo ${MAX_NAME_LENGTH} caracteres.`;
  const taken = listChannels(db).some((x) => x.id !== ignoreId && stripAccents(x.name) === stripAccents(name));
  return taken ? "Já existe um canal com esse nome." : null;
}

const isInUse = (db: Db, id: number) => db.select({ id: reservation.id }).from(reservation).where(eq(reservation.channelId, id)).limit(1).get() !== undefined;

export function listChannelsWithUse(db: Db, actor: Actor): { ok: true; channels: { id: number; name: string; inUse: boolean }[] } | Failure {
  if (!can(actor.role, "settings", "read")) return noPermission;
  return { ok: true, channels: listChannels(db).map((x) => ({ ...x, inUse: isInUse(db, x.id) })) };
}

export function createChannel(db: Db, actor: Actor, name: string): { ok: true; id: number } | Failure {
  if (!can(actor.role, "settings", "write")) return noPermission;
  const clean = name.trim();
  const error = nameError(db, clean);
  if (error) return invalid(error);
  return { ok: true, id: db.insert(channel).values({ name: clean }).returning().get().id };
}

export function renameChannel(db: Db, actor: Actor, id: number, name: string): { ok: true } | Failure {
  if (!can(actor.role, "settings", "write")) return noPermission;
  if (!listChannels(db).some((x) => x.id === id)) return notFound("Canal");
  const clean = name.trim();
  const error = nameError(db, clean, id);
  if (error) return invalid(error);
  db.update(channel).set({ name: clean }).where(eq(channel.id, id)).run();
  return { ok: true };
}

export function removeChannel(db: Db, actor: Actor, id: number): { ok: true } | Failure {
  if (!can(actor.role, "settings", "write")) return noPermission;
  const all = listChannels(db);
  if (!all.some((x) => x.id === id)) return notFound("Canal");
  if (isInUse(db, id)) return invalid("Esse canal tem reservas e não pode ser removido.");
  if (all.length === 1) return invalid("O app precisa de pelo menos um canal.");
  db.delete(channel).where(eq(channel.id, id)).run();
  return { ok: true };
}
