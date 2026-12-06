import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { messageTemplate } from "@/db/schema";
import { can } from "@/lib/access/policies";
import { visibleProperty, invalid, notFound, noPermission, type Failure, type Actor } from "@/lib/calendar/service";
import { unknownFields } from "@/lib/domain/messages";

// Modelo de mensagem: texto de um Imóvel com campos da Reserva. Só Dono e Gestor (recurso "mensagem").

export type MessageTemplate = { id: number; propertyId: number; title: string; text: string };

const MAX_TITLE_LENGTH = 80;
const MAX_TEXT_LENGTH = 4000;

type Data = { propertyId: number; title: string; text: string };

function validate(d: { title: string; text: string }): string | null {
  if (!d.title.trim()) return "Dê um título ao modelo.";
  if (d.title.trim().length > MAX_TITLE_LENGTH) return `O título pode ter no máximo ${MAX_TITLE_LENGTH} caracteres.`;
  if (!d.text.trim()) return "Escreva o texto do modelo.";
  if (d.text.length > MAX_TEXT_LENGTH) return `O texto pode ter no máximo ${MAX_TEXT_LENGTH} caracteres.`;
  return null;
}

/** Avisa (sem bloquear) sobre campos que o sistema não conhece, ex.: {apelido}. */
function fieldsWarning(text: string): string | undefined {
  const unknown = unknownFields(text);
  if (unknown.length === 0) return undefined;
  return `Salvo, mas estes campos não existem e vão aparecer como estão: ${unknown.map((c) => `{${c}}`).join(", ")}.`;
}

/** Modelos dos imóveis que o usuário pode ver (todos, ou só de um imóvel). */
export function listTemplates(db: Db, actor: Actor, propertyId?: number): { ok: true; templates: MessageTemplate[] } | Failure {
  if (!can(actor.role, "message", "read")) return noPermission;
  const templates = db
    .select()
    .from(messageTemplate)
    .orderBy(asc(messageTemplate.propertyId), asc(messageTemplate.title))
    .all()
    .filter((m) => (propertyId === undefined || m.propertyId === propertyId) && visibleProperty(db, actor, m.propertyId))
    .map((m) => ({ id: m.id, propertyId: m.propertyId, title: m.title, text: m.text }));
  return { ok: true, templates };
}

export function createTemplate(db: Db, actor: Actor, d: Data, now = new Date()): { ok: true; id: number; warning?: string } | Failure {
  if (!can(actor.role, "message", "write")) return noPermission;
  if (!visibleProperty(db, actor, d.propertyId)) return notFound("Imóvel");
  const error = validate(d);
  if (error) return invalid(error);
  const m = db.insert(messageTemplate).values({ propertyId: d.propertyId, title: d.title.trim(), text: d.text.trim(), createdAt: now }).returning().get();
  const warning = fieldsWarning(d.text);
  return { ok: true, id: m.id, ...(warning ? { warning } : {}) };
}

export function updateTemplate(db: Db, actor: Actor, id: number, d: { title: string; text: string }): { ok: true; warning?: string } | Failure {
  if (!can(actor.role, "message", "write")) return noPermission;
  const current = db.select().from(messageTemplate).where(eq(messageTemplate.id, id)).get();
  if (!current || !visibleProperty(db, actor, current.propertyId)) return notFound("Modelo");
  const error = validate(d);
  if (error) return invalid(error);
  db.update(messageTemplate).set({ title: d.title.trim(), text: d.text.trim() }).where(eq(messageTemplate.id, id)).run();
  const warning = fieldsWarning(d.text);
  return { ok: true, ...(warning ? { warning } : {}) };
}

export function removeTemplate(db: Db, actor: Actor, id: number): { ok: true } | Failure {
  if (!can(actor.role, "message", "write")) return noPermission;
  const current = db.select().from(messageTemplate).where(eq(messageTemplate.id, id)).get();
  if (!current || !visibleProperty(db, actor, current.propertyId)) return notFound("Modelo");
  db.delete(messageTemplate).where(eq(messageTemplate.id, id)).run();
  return { ok: true };
}
