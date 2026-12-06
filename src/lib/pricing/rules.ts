import { asc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { priceRule, priceRuleVersion } from "@/db/schema";
import type { DateString } from "@/lib/domain/dates";
import { activeRules, maskToWeekdays, type ActiveRule, type RuleVersion } from "@/lib/domain/price-rules";

// Leitura das Regras de preço no banco, sem regra de acesso: quem a usa (calendário, serviço de preços)
// já checou o que o usuário pode ver. Fica fora de calendar/service.ts para os dois módulos poderem usá-la sem ciclo.

function toVersion(v: typeof priceRuleVersion.$inferSelect): RuleVersion {
  return { id: v.id, ruleId: v.ruleId, effectiveFrom: v.effectiveFrom, ended: v.ended, weekdays: maskToWeekdays(v.weekdays), kind: v.kind, value: v.value };
}

/** Todas as versões de todas as regras de um imóvel. */
export function ruleVersions(db: Db, propertyId: number): RuleVersion[] {
  const ids = db.select({ id: priceRule.id }).from(priceRule).where(eq(priceRule.propertyId, propertyId)).all().map((r) => r.id);
  if (ids.length === 0) return [];
  return db.select().from(priceRuleVersion).where(inArray(priceRuleVersion.ruleId, ids)).orderBy(asc(priceRuleVersion.effectiveFrom), asc(priceRuleVersion.id)).all().map(toVersion);
}

/** As regras que valem para uma reserva lançada em `asOf`. */
export function rulesInEffect(db: Db, propertyId: number, asOf: DateString): ActiveRule[] {
  return activeRules(ruleVersions(db, propertyId), asOf);
}
