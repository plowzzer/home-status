"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { parseCurrency } from "@/lib/domain/money";
import { requireUser } from "@/lib/access/session";
import * as service from "@/lib/calendar/service";
import * as pricing from "@/lib/pricing/service";
import { parseRuleValue, parseWeekdayValues, type RuleKind } from "@/lib/domain/price-rules";
import type { FormState } from "@/app/access/state";

const text = (d: FormData, field: string) => String(d.get(field) ?? "").trim();
const integer = (d: FormData, field: string) => {
  const t = text(d, field);
  return /^\d+$/.test(t) ? Number(t) : NaN;
};

async function actor(): Promise<service.Actor> {
  const u = await requireUser();
  return { id: u.id, role: u.role };
}

function response(r: { ok: true } | service.Failure, warning: string): FormState {
  if (!r.ok) return { error: r.message };
  revalidatePath("/", "layout");
  return { warning, done: true };
}

// ---- Imóveis ----

function parseProperty(d: FormData) {
  const price = parseCurrency(text(d, "price"));
  // O marcador separa "desmarcou todos" (erro) de um formulário que não mostra os canais.
  const channelIds = d.has("has_channels") ? d.getAll("channel").map(Number) : undefined;
  const listings = [...d.keys()].filter((k) => k.startsWith("listing:")).map((k) => ({ channelId: Number(k.slice("listing:".length)), listingId: text(d, k) }));
  return { name: text(d, "name"), checkinTime: text(d, "checkin"), checkoutTime: text(d, "checkout"), basePriceCents: price ?? 0, channelIds, listings };
}

export async function createPropertyAction(_: FormState, d: FormData): Promise<FormState> {
  const r = service.createProperty(getDb(), await actor(), parseProperty(d));
  return response(r, "Imóvel cadastrado.");
}

export async function updatePropertyAction(id: number, _: FormState, d: FormData): Promise<FormState> {
  const q = await actor();
  // Quem não vê preços não envia o campo; nesse caso o preço-base fica como está.
  const data: Partial<ReturnType<typeof parseProperty>> = parseProperty(d);
  if (!d.has("price")) delete data.basePriceCents;
  return response(service.updateProperty(getDb(), q, id, data), "Imóvel atualizado.");
}

export async function togglePropertyAction(id: number, active: boolean): Promise<void> {
  service.updateProperty(getDb(), await actor(), id, { active });
  revalidatePath("/", "layout");
}

export async function grantPropertiesAction(userId: number, _: FormState, d: FormData): Promise<FormState> {
  const ids = d.getAll("property").map((v) => Number(v)).filter(Number.isInteger);
  return response(service.setStaffProperties(getDb(), await actor(), userId, ids), "Imóveis liberados atualizados.");
}

// ---- Reservas, bloqueios e preços ----

export async function createReservationAction(_: FormState, d: FormData): Promise<FormState> {
  const amountText = text(d, "amount");
  const amount = amountText === "" ? null : parseCurrency(amountText);
  if (amountText !== "" && amount === null) return { error: "Informe o valor no formato 1.234,56." };
  const monthly = d.has("is_monthly") ? parseCurrency(text(d, "monthly")) : null;
  if (d.has("is_monthly") && !monthly) return { error: "Informe o valor do mês no formato 3.000,00." };
  // Cliente: um já cadastrado (campo "cliente") ou um novo, criado junto com a reserva ("novo_nome").
  const customerText = text(d, "customer");
  const customerId = customerText === "" ? null : integer(d, "customer");
  if (customerId !== null && Number.isNaN(customerId)) return { error: "Escolha um cliente da lista." };
  const newName = text(d, "new_name");
  const r = service.createReservation(getDb(), await actor(), {
    propertyId: integer(d, "property"),
    channelId: integer(d, "channel"),
    checkIn: text(d, "checkIn"),
    checkOut: text(d, "checkOut"),
    guests: integer(d, "guests"),
    grossAmountCents: amount,
    monthlyAmountCents: monthly,
    customerId,
    newCustomer: customerId === null && newName ? { name: newName, phone: text(d, "new_phone"), email: text(d, "new_email") } : undefined,
    note: text(d, "note"),
    externalCode: text(d, "external_code"),
  });
  if (!r.ok) return { error: r.message };
  revalidatePath("/", "layout");
  return r.warning ? { warning: `Reserva lançada. ${r.warning}` } : { warning: "Reserva lançada.", done: true };
}

/** Resumo ao vivo do formulário de Nova reserva (não grava nada). */
export async function previewReservationAction(propertyId: number, checkIn: string, checkOut: string): Promise<service.ReservationPreview | { error: string }> {
  const r = service.previewReservation(getDb(), await actor(), { propertyId, checkIn, checkOut });
  return r.ok ? r.preview : { error: r.message };
}

export async function createBlockAction(_: FormState, d: FormData): Promise<FormState> {
  const r = service.createBlock(getDb(), await actor(), {
    propertyId: integer(d, "property"),
    firstNight: text(d, "first"),
    lastNight: text(d, "last"),
    reason: text(d, "reason"),
  });
  return response(r, "Período bloqueado.");
}

export async function removeBlockAction(id: number): Promise<void> {
  service.removeBlock(getDb(), await actor(), id);
  revalidatePath("/", "layout");
}

export async function createAdjustmentAction(_: FormState, d: FormData): Promise<FormState> {
  const price = parseCurrency(text(d, "price"));
  if (price === null) return { error: "Informe o preço da noite no formato 350,00." };
  const minimumText = text(d, "minimum");
  const r = service.createAdjustment(getDb(), await actor(), {
    propertyId: integer(d, "property"),
    firstNight: text(d, "first"),
    lastNight: text(d, "last"),
    priceCents: price,
    minimumStay: minimumText === "" ? null : integer(d, "minimum"),
  });
  return response(r, "Ajuste de preço salvo.");
}

export async function removeAdjustmentAction(id: number): Promise<void> {
  service.removeAdjustment(getDb(), await actor(), id);
  revalidatePath("/", "layout");
}

// ---- Regras de preço por dia da semana ----

function parseRule(d: FormData): pricing.RuleInput | string {
  const kind: RuleKind = text(d, "kind") === "fixed" ? "fixed" : "percent";
  const value = parseRuleValue(kind, text(d, "value"));
  if (value === null) return kind === "percent" ? "Informe uma porcentagem inteira, como 10 ou -5." : "Informe o preço no formato 1.234,56.";
  return { weekdays: parseWeekdayValues(d.getAll("weekday").map(String)), kind, value, effectiveFrom: text(d, "from") };
}

export async function createPriceRuleAction(propertyId: number, _: FormState, d: FormData): Promise<FormState> {
  const rule = parseRule(d);
  if (typeof rule === "string") return { error: rule };
  return response(pricing.createPriceRule(getDb(), await actor(), propertyId, rule), "Regra criada.");
}

export async function changePriceRuleAction(ruleId: number, _: FormState, d: FormData): Promise<FormState> {
  const rule = parseRule(d);
  if (typeof rule === "string") return { error: rule };
  return response(pricing.changePriceRule(getDb(), await actor(), ruleId, rule), "Regra alterada.");
}

export async function endPriceRuleAction(ruleId: number, _: FormState, d: FormData): Promise<FormState> {
  return response(pricing.endPriceRule(getDb(), await actor(), ruleId, text(d, "from")), "Regra removida a partir da data.");
}
