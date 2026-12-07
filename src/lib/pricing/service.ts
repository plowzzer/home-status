import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { priceRule, priceRuleVersion } from "@/db/schema";
import { can } from "@/lib/access/policies";
import { invalid, noPermission, notFound, todayOf, visibleProperty, type Actor, type Failure } from "@/lib/calendar/service";
import { formatDateBr, isDate, type DateString } from "@/lib/domain/dates";
import {
  activeRules,
  endDate,
  findWeekdayConflict,
  latestVersion,
  validateRuleValue,
  weekdaysToMask,
  type RuleKind,
  type RuleVersion,
} from "@/lib/domain/price-rules";
import { ruleVersions } from "./rules";

// Regras de preço de um Imóvel: criar, alterar e remover são sempre "a partir de" uma data (hoje ou depois),
// e cada mudança é uma versão nova. Dono e Gestor mexem (permissão de preços); Equipe nunca vê.

export type RuleInput = { weekdays: number[]; kind: RuleKind; value: number; effectiveFrom: DateString };

export type RuleVersionView = { effectiveFrom: DateString; ended: boolean; weekdays: number[]; kind: RuleKind; value: number };

export type PriceRuleView = {
  id: number;
  /** A versão vigente hoje; null se a regra ainda não começou. */
  current: RuleVersionView | null;
  /** Mudanças já agendadas para depois de hoje, em ordem. */
  scheduled: RuleVersionView[];
};

const view = (v: RuleVersion): RuleVersionView => ({ effectiveFrom: v.effectiveFrom, ended: v.ended, weekdays: v.weekdays, kind: v.kind, value: v.value });

function validateInput(d: RuleInput, today: DateString): { weekdays: number[] } | string {
  const weekdays = [...new Set(d.weekdays)].sort((a, b) => a - b);
  if (weekdays.length === 0) return "Marque pelo menos um dia da semana.";
  if (weekdays.some((w) => !Number.isInteger(w) || w < 0 || w > 6)) return "Dia da semana inválido.";
  const valueError = validateRuleValue(d.kind, d.value);
  if (valueError) return valueError;
  const dateError = validateDate(d.effectiveFrom, today);
  if (dateError) return dateError;
  return { weekdays };
}

function validateDate(date: DateString, today: DateString): string | null {
  if (!isDate(date)) return "Informe a data a partir da qual a regra vale.";
  if (date < today) return "A data precisa ser hoje ou depois: o que já passou não muda.";
  return null;
}

/** Grava a versão se não houver conflito de dia da semana; confere e grava na mesma transação. */
function addVersion(db: Db, ruleId: number | null, propertyId: number, v: Omit<RuleVersion, "id" | "ruleId">, now: Date): { ok: true; ruleId: number } | Failure {
  const result = db.transaction(
    (tx) => {
      const existing = ruleVersions(tx as unknown as Db, propertyId);
      const conflict = findWeekdayConflict(existing, { id: 0, ruleId: ruleId ?? -1, ...v });
      if (conflict) return { conflict };
      const id = ruleId ?? tx.insert(priceRule).values({ propertyId, createdAt: now }).returning().get().id;
      tx.insert(priceRuleVersion)
        .values({ ruleId: id, effectiveFrom: v.effectiveFrom, ended: v.ended, weekdays: weekdaysToMask(v.weekdays), kind: v.kind, value: v.value, createdAt: now })
        .run();
      return { id };
    },
    { behavior: "immediate" },
  );
  if ("conflict" in result && result.conflict) return { ok: false, reason: "conflict", message: result.conflict };
  return { ok: true, ruleId: result.id! };
}

export function createPriceRule(db: Db, actor: Actor, propertyId: number, d: RuleInput, now = new Date()): { ok: true; id: number } | Failure {
  if (!can(actor.role, "prices", "write")) return noPermission;
  if (!visibleProperty(db, actor, propertyId)) return notFound("Imóvel");
  const checked = validateInput(d, todayOf(now));
  if (typeof checked === "string") return invalid(checked);
  const r = addVersion(db, null, propertyId, { effectiveFrom: d.effectiveFrom, ended: false, weekdays: checked.weekdays, kind: d.kind, value: d.value }, now);
  return r.ok ? { ok: true, id: r.ruleId } : r;
}

/** A regra, se existe, é de um imóvel visível e ainda não terminou. */
function liveRule(db: Db, actor: Actor, ruleId: number, today: DateString): { propertyId: number; versions: RuleVersion[] } | null {
  const rule = db.select().from(priceRule).where(eq(priceRule.id, ruleId)).get();
  if (!rule || !visibleProperty(db, actor, rule.propertyId)) return null;
  const versions = ruleVersions(db, rule.propertyId).filter((v) => v.ruleId === ruleId);
  const end = endDate(versions);
  if (end !== null && end <= today) return null; // já deixou de valer
  const stillExists = activeRules(versions, today).length > 0 || versions.some((v) => v.effectiveFrom > today && !v.ended);
  return stillExists ? { propertyId: rule.propertyId, versions } : null;
}

/** "Alterar a partir de": nova versão completa (dias e valor). As anteriores ficam. */
export function changePriceRule(db: Db, actor: Actor, ruleId: number, d: RuleInput, now = new Date()): { ok: true } | Failure {
  if (!can(actor.role, "prices", "write")) return noPermission;
  const today = todayOf(now);
  const rule = liveRule(db, actor, ruleId, today);
  if (!rule) return notFound("Regra");
  const checked = validateInput(d, today);
  if (typeof checked === "string") return invalid(checked);
  const end = endDate(rule.versions);
  if (end !== null && d.effectiveFrom >= end) return invalid(`Essa regra deixa de valer em ${formatDateBr(end)}: escolha uma data antes disso.`);
  const r = addVersion(db, ruleId, rule.propertyId, { effectiveFrom: d.effectiveFrom, ended: false, weekdays: checked.weekdays, kind: d.kind, value: d.value }, now);
  return r.ok ? { ok: true } : r;
}

/** "Deixa de valer a partir de": a regra continua valendo até lá e depois some. */
export function endPriceRule(db: Db, actor: Actor, ruleId: number, effectiveFrom: DateString, now = new Date()): { ok: true } | Failure {
  if (!can(actor.role, "prices", "write")) return noPermission;
  const today = todayOf(now);
  const rule = liveRule(db, actor, ruleId, today);
  if (!rule) return notFound("Regra");
  const dateError = validateDate(effectiveFrom, today);
  if (dateError) return invalid(dateError);
  const end = endDate(rule.versions);
  if (end !== null) return invalid(`Essa regra já deixa de valer em ${formatDateBr(end)}.`);
  // A versão que termina leva os dias e o valor da que valia, só para não deixar campos vazios.
  // Sem remoção já marcada (checado acima), a regra tem ao menos uma versão que não é de remoção.
  const last = latestVersion(rule.versions)!;
  const r = addVersion(db, ruleId, rule.propertyId, { effectiveFrom, ended: true, weekdays: last.weekdays, kind: last.kind, value: last.value }, now);
  return r.ok ? { ok: true } : r;
}

/** As regras de um imóvel: a vigente hoje e o que já está agendado. Regras que já terminaram não aparecem. */
export function listPriceRules(db: Db, actor: Actor, propertyId: number, now = new Date()): { ok: true; rules: PriceRuleView[] } | Failure {
  if (!can(actor.role, "prices", "read")) return noPermission;
  if (!visibleProperty(db, actor, propertyId)) return notFound("Imóvel");
  const today = todayOf(now);
  const byRule = new Map<number, RuleVersion[]>();
  for (const v of ruleVersions(db, propertyId)) byRule.set(v.ruleId, [...(byRule.get(v.ruleId) ?? []), v]);
  const rules: PriceRuleView[] = [];
  for (const [id, versions] of byRule) {
    const current = activeRules(versions, today)[0];
    const currentVersion = current ? latestVersion(versions, today) : null;
    const end = endDate(versions);
    // Mudanças agendadas para depois da remoção nunca vão valer: não aparecem.
    const upcoming = versions.filter((v) => v.effectiveFrom > today && (end === null || v.effectiveFrom < end || (v.ended && v.effectiveFrom === end))).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom) || a.id - b.id);
    // Duas mudanças para o mesmo dia: só a última vai valer.
    const scheduled = upcoming.filter((v, i) => upcoming[i + 1]?.effectiveFrom !== v.effectiveFrom);
    if (!currentVersion && !scheduled.some((v) => !v.ended)) continue;
    rules.push({ id, current: currentVersion ? view(currentVersion) : null, scheduled: scheduled.map(view) });
  }
  return { ok: true, rules: rules.sort((a, b) => a.id - b.id) };
}
