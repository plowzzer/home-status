import type { Db } from "@/db/client";
import { listProperties, type Actor } from "@/lib/calendar/service";
import { listCategories, reservationOptions } from "@/lib/finance/service";
import type { EntryFormOptions } from "./entry-fields";

/** O que os formulários de Lançamento precisam para montar as listas. Só o Dono recebe algo. */
export function entryFormOptions(db: Db, actor: Actor): EntryFormOptions {
  const categories = listCategories(db, actor);
  const reservations = reservationOptions(db, actor);
  return {
    categories: categories.ok ? categories.categories.map(({ id, name, direction, system }) => ({ id, name, direction, system })) : [],
    properties: listProperties(db, actor, { includeInactive: true }).map(({ id, name }) => ({ id, name })),
    reservations: reservations.ok ? reservations.options : [],
  };
}
