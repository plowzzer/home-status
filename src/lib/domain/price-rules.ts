import type { DateString } from "./dates";
import { formatCurrency, parseCurrency } from "./money";

// Regra de preço: o valor da noite para certos dias da semana, em preço fixo ou porcentagem sobre o Preço-base.
// Muda por versão ("a partir de" uma data). Módulo puro: o banco e a tela só usam o que sai daqui.

export type RuleKind = "percent" | "fixed";

/** Uma versão de uma regra: vale de `effectiveFrom` em diante, até a próxima versão da mesma regra. */
export type RuleVersion = {
  id: number;
  ruleId: number;
  effectiveFrom: DateString;
  /** A regra deixa de valer a partir de `effectiveFrom`. */
  ended: boolean;
  /** 0 = domingo ... 6 = sábado: o dia em que a noite começa. */
  weekdays: number[];
  kind: RuleKind;
  /** Porcentagem inteira, ou preço da noite em centavos. */
  value: number;
};

/** A regra como vale numa data. */
export type ActiveRule = { ruleId: number; weekdays: number[]; kind: RuleKind; value: number };

export const MIN_PERCENT = -90;
export const MAX_PERCENT = 500;
/** Preço fixo máximo por noite: R$ 1.000.000,00. Evita valores absurdos (ou fora do inteiro seguro) no banco. */
export const MAX_FIXED_CENTS = 100_000_000;

const SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const FULL = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** Preço da noite dada por uma regra; a porcentagem incide sobre o Preço-base, ao centavo mais próximo, no mínimo 1 centavo. */
export function ruleNightPrice(rule: Pick<ActiveRule, "kind" | "value">, basePriceCents: number): number {
  if (rule.kind === "fixed") return rule.value;
  return Math.max(1, Math.round((basePriceCents * (100 + rule.value)) / 100));
}

export function validateRuleValue(kind: RuleKind, value: number): string | null {
  if (!Number.isInteger(value)) return kind === "percent" ? "Informe uma porcentagem inteira, como 10 ou -5." : "Informe um preço válido.";
  if (kind === "fixed") {
    if (value <= 0) return "Informe um preço maior que zero.";
    return value > MAX_FIXED_CENTS ? `O preço fixo não pode passar de ${formatCurrency(MAX_FIXED_CENTS)}.` : null;
  }
  if (value === 0) return "Uma porcentagem de zero não muda nada: informe um valor diferente de zero.";
  if (value < MIN_PERCENT || value > MAX_PERCENT) return `A porcentagem precisa ficar entre ${MIN_PERCENT}% e +${MAX_PERCENT}%.`;
  return null;
}

/** Os dias da semana (0 = domingo … 6 = sábado) vindos de um formulário; vazio e lixo são ignorados. */
export function parseWeekdayValues(values: string[]): number[] {
  return values.map((v) => v.trim()).filter((v) => /^[0-6]$/.test(v)).map(Number);
}

/** "10", "+10%", "-5 %" → número inteiro; qualquer outra coisa → null. */
export function parsePercent(text: string): number | null {
  const t = text.replace(/[%\s]/g, "").replace("−", "-");
  return /^[+-]?\d+$/.test(t) ? Number(t) : null;
}

/** O dia em que a regra deixa de valer (a primeira versão de remoção), ou null. Remover é definitivo. */
export function endDate(versions: RuleVersion[]): DateString | null {
  const ends = versions.filter((v) => v.ended).map((v) => v.effectiveFrom);
  return ends.length === 0 ? null : ends.reduce((a, b) => (a < b ? a : b));
}

/** A versão (não de remoção) mais recente com vigência até `asOf` (sem `asOf`, a mais recente de todas); no mesmo dia, a de maior id. */
export function latestVersion(versions: RuleVersion[], asOf?: DateString): RuleVersion | null {
  let latest: RuleVersion | null = null;
  for (const v of versions) {
    if (v.ended || (asOf !== undefined && v.effectiveFrom > asOf)) continue;
    if (!latest || v.effectiveFrom > latest.effectiveFrom || (v.effectiveFrom === latest.effectiveFrom && v.id > latest.id)) latest = v;
  }
  return latest;
}

/**
 * As regras vigentes numa data: de cada regra vale a versão mais recente com vigência até ali. Depois do dia em
 * que a regra é removida ela não volta, mesmo que haja uma mudança agendada para depois.
 */
export function activeRules(versions: RuleVersion[], asOf: DateString): ActiveRule[] {
  const byRule = new Map<number, RuleVersion[]>();
  for (const v of versions) byRule.set(v.ruleId, [...(byRule.get(v.ruleId) ?? []), v]);
  const active: ActiveRule[] = [];
  for (const [ruleId, own] of byRule) {
    const end = endDate(own);
    if (end !== null && end <= asOf) continue;
    const latest = latestVersion(own, asOf);
    if (latest) active.push({ ruleId, weekdays: latest.weekdays, kind: latest.kind, value: latest.value });
  }
  return active;
}

/**
 * Recusa uma versão que faria um dia da semana ficar em duas regras ao mesmo tempo, em qualquer momento
 * a partir da vigência dela (inclusive mudanças já agendadas mais adiante). Devolve a mensagem, ou null.
 */
export function findWeekdayConflict(existing: RuleVersion[], candidate: RuleVersion): string | null {
  if (candidate.ended) return null;
  const all = [...existing, { ...candidate, id: Math.max(0, ...existing.map((v) => v.id)) + 1 }];
  const moments = new Set<DateString>([candidate.effectiveFrom]);
  for (const v of all) if (v.effectiveFrom > candidate.effectiveFrom) moments.add(v.effectiveFrom);
  for (const moment of [...moments].sort()) {
    const taken = new Set<number>();
    for (const rule of activeRules(all, moment)) {
      for (const day of rule.weekdays) {
        if (taken.has(day)) return `${FULL[day][0].toUpperCase()}${FULL[day].slice(1)} já tem uma regra.`;
        taken.add(day);
      }
    }
  }
  return null;
}

/** "sex e sáb · +10%", "dom · −5%", "todos os dias · R$ 400,00". */
export function describeRule(rule: Pick<ActiveRule, "weekdays" | "kind" | "value">): string {
  return `${describeDays(rule.weekdays)} · ${describeValue(rule)}`;
}

export function describeDays(weekdays: number[]): string {
  const days = [...new Set(weekdays)].sort((a, b) => a - b);
  if (days.length === 7) return "todos os dias";
  const names = days.map((d) => SHORT[d]);
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}

export function describeValue(rule: Pick<ActiveRule, "kind" | "value">): string {
  if (rule.kind === "fixed") return formatCurrency(rule.value);
  return `${rule.value > 0 ? "+" : "−"}${Math.abs(rule.value)}%`;
}

/** Dias da semana como bits (bit 0 = domingo ... bit 6 = sábado), a forma em que o banco guarda. */
export function weekdaysToMask(weekdays: number[]): number {
  return weekdays.reduce((mask, d) => mask | (1 << d), 0);
}

export function maskToWeekdays(mask: number): number[] {
  return [0, 1, 2, 3, 4, 5, 6].filter((d) => (mask & (1 << d)) !== 0);
}

/** O valor digitado no formulário: porcentagem inteira ou dinheiro (em centavos). */
export function parseRuleValue(kind: RuleKind, text: string): number | null {
  return kind === "percent" ? parsePercent(text) : parseCurrency(text);
}

const PLURAL = ["domingos", "segundas", "terças", "quartas", "quintas", "sextas", "sábados"];

/** "R$ 172,38 para sextas e sábados": a prévia do formulário. Null se ainda não dá para calcular. */
export function previewRuleText(rule: Pick<ActiveRule, "weekdays" | "kind" | "value">, basePriceCents: number): string | null {
  if (rule.weekdays.length === 0 || basePriceCents <= 0 || validateRuleValue(rule.kind, rule.value) !== null) return null;
  const days = [...new Set(rule.weekdays)].sort((a, b) => a - b);
  const names = days.length === 7 ? "todos os dias" : joinNames(days.map((d) => PLURAL[d]));
  return `${formatCurrency(ruleNightPrice(rule, basePriceCents))} para ${names}`;
}

function joinNames(names: string[]): string {
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}
