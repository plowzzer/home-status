import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { channel, property, propertyDisabledChannel, propertyListing, reservation } from "@/db/schema";
import { can } from "@/lib/access/policies";
import { channelsByProperty, invalid, listChannels, noPermission, notFound, type Actor, type Failure } from "@/lib/calendar/service";
import { DEFAULT_CHANNEL_ICON, isChannelIcon } from "@/lib/domain/channel-icons";
import { stripAccents } from "@/lib/domain/search";

// Cadastro dos Canais. O formulário de reserva lê pelo reservationChannels do calendário.

const MAX_NAME_LENGTH = 60;

function nameError(db: Db, name: string, ignoreId?: number): string | null {
  if (!name) return "Informe o nome do canal.";
  if (name.length > MAX_NAME_LENGTH) return `O nome pode ter no máximo ${MAX_NAME_LENGTH} caracteres.`;
  const taken = listChannels(db).some((x) => x.id !== ignoreId && stripAccents(x.name) === stripAccents(name));
  return taken ? "Já existe um canal com esse nome." : null;
}

const isInUse = (db: Db, id: number) => db.select({ id: reservation.id }).from(reservation).where(eq(reservation.channelId, id)).limit(1).get() !== undefined;

/** Por que o canal não pode sair de uso, ou null: sobraria um imóvel (ou o app) sem canal nenhum. */
function neededBy(db: Db, id: number): string | null {
  if (!listChannels(db).some((x) => x.active && x.id !== id)) return "O app precisa de pelo menos um canal ativo.";
  // Os inativos também contam: reativado, o imóvel precisa de um canal para receber reserva.
  const properties = db.select({ id: property.id, name: property.name }).from(property).all();
  const enabled = channelsByProperty(db, properties.map((p) => p.id));
  const stranded = properties.find((p) => enabled[p.id].length > 0 && enabled[p.id].every((c) => c === id));
  return stranded ? `${stranded.name} ficaria sem canal. Marque outro canal no imóvel antes.` : null;
}

export type ChannelWithUse = { id: number; name: string; icon: string; active: boolean; inUse: boolean };

export function listChannelsWithUse(db: Db, actor: Actor): { ok: true; channels: ChannelWithUse[] } | Failure {
  if (!can(actor.role, "settings", "read")) return noPermission;
  return { ok: true, channels: listChannels(db).map((x) => ({ ...x, inUse: isInUse(db, x.id) })) };
}

export function createChannel(db: Db, actor: Actor, name: string, icon: string = DEFAULT_CHANNEL_ICON): { ok: true; id: number } | Failure {
  if (!can(actor.role, "settings", "write")) return noPermission;
  const clean = name.trim();
  const error = nameError(db, clean);
  if (error) return invalid(error);
  if (!isChannelIcon(icon)) return invalid("Escolha um ícone da lista.");
  return { ok: true, id: db.insert(channel).values({ name: clean, icon }).returning().get().id };
}

export function updateChannel(db: Db, actor: Actor, id: number, d: { name?: string; icon?: string }): { ok: true } | Failure {
  if (!can(actor.role, "settings", "write")) return noPermission;
  const current = listChannels(db).find((x) => x.id === id);
  if (!current) return notFound("Canal");
  const name = (d.name ?? current.name).trim();
  const error = nameError(db, name, id);
  if (error) return invalid(error);
  const icon = d.icon ?? current.icon;
  if (!isChannelIcon(icon)) return invalid("Escolha um ícone da lista.");
  db.update(channel).set({ name, icon }).where(eq(channel.id, id)).run();
  return { ok: true };
}

export function setChannelActive(db: Db, actor: Actor, id: number, active: boolean): { ok: true } | Failure {
  if (!can(actor.role, "settings", "write")) return noPermission;
  if (!listChannels(db).some((x) => x.id === id)) return notFound("Canal");
  const error = active ? null : neededBy(db, id);
  if (error) return invalid(error);
  db.update(channel).set({ active }).where(eq(channel.id, id)).run();
  return { ok: true };
}

export function removeChannel(db: Db, actor: Actor, id: number): { ok: true } | Failure {
  if (!can(actor.role, "settings", "write")) return noPermission;
  if (!listChannels(db).some((x) => x.id === id)) return notFound("Canal");
  if (isInUse(db, id)) return invalid("Esse canal tem reservas e não pode ser removido. Você pode desativá-lo.");
  const error = neededBy(db, id);
  if (error) return invalid(error);
  db.transaction((tx) => {
    tx.delete(propertyDisabledChannel).where(eq(propertyDisabledChannel.channelId, id)).run();
    tx.delete(propertyListing).where(eq(propertyListing.channelId, id)).run();
    tx.delete(channel).where(eq(channel.id, id)).run();
  });
  return { ok: true };
}
