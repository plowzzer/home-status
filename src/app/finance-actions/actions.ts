"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { requireUser } from "@/lib/access/session";
import type { Actor, Failure } from "@/lib/calendar/service";
import * as channels from "@/lib/channels/service";
import { parseCurrency } from "@/lib/domain/money";
import * as finance from "@/lib/finance/service";
import type { FormState } from "@/app/access/state";

// Ações de tela do Financeiro. Cada uma só traduz o formulário; quem decide o que é permitido é o serviço.

const text = (d: FormData, field: string) => String(d.get(field) ?? "").trim();
const optionalId = (d: FormData, field: string) => (text(d, field) === "" ? null : Number(text(d, field)));

async function actor(): Promise<Actor> {
  const u = await requireUser();
  return { id: u.id, role: u.role };
}

function response(r: { ok: true } | Failure, warning: string): FormState {
  if (!r.ok) return { error: r.message };
  revalidatePath("/", "layout");
  return { warning, done: true };
}

// ---- Lançamentos ----

function parseEntry(d: FormData): finance.EntryData | { error: string } {
  const amountCents = parseCurrency(text(d, "amount"));
  if (amountCents === null) return { error: "Informe o valor no formato 250,00." };
  return {
    date: text(d, "date"),
    amountCents,
    categoryId: Number(text(d, "category")),
    propertyId: optionalId(d, "property"),
    reservationId: optionalId(d, "reservation"),
    note: text(d, "note"),
  };
}

export async function createEntryAction(_: FormState, d: FormData): Promise<FormState> {
  const data = parseEntry(d);
  if ("error" in data) return data;
  return response(finance.createEntry(getDb(), await actor(), data), "Lançamento salvo.");
}

export async function updateEntryAction(id: number, _: FormState, d: FormData): Promise<FormState> {
  const data = parseEntry(d);
  if ("error" in data) return data;
  return response(finance.updateEntry(getDb(), await actor(), id, data), "Lançamento atualizado.");
}

export async function removeEntryAction(id: number): Promise<void> {
  finance.removeEntry(getDb(), await actor(), id);
  revalidatePath("/", "layout");
}

export async function registerPayoutAction(reservationId: number, _: FormState, d: FormData): Promise<FormState> {
  const receivedCents = parseCurrency(text(d, "received"));
  if (receivedCents === null) return { error: "Informe o valor recebido no formato 250,00." };
  const feeCents = text(d, "fee") === "" ? 0 : parseCurrency(text(d, "fee"));
  if (feeCents === null) return { error: "Informe a taxa no formato 250,00, ou deixe em branco." };
  const r = finance.registerPayout(getDb(), await actor(), reservationId, { date: text(d, "date"), receivedCents, feeCents, note: text(d, "note") });
  return response(r, "Repasse lançado.");
}

// ---- Categorias ----

export async function createCategoryAction(direction: string, _: FormState, d: FormData): Promise<FormState> {
  return response(finance.createCategory(getDb(), await actor(), { name: text(d, "name"), direction }), "Categoria criada.");
}

export async function renameCategoryAction(id: number, _: FormState, d: FormData): Promise<FormState> {
  return response(finance.renameCategory(getDb(), await actor(), id, text(d, "name")), "Categoria renomeada.");
}

export async function removeCategoryAction(id: number): Promise<void> {
  finance.removeCategory(getDb(), await actor(), id);
  revalidatePath("/", "layout");
}

// ---- Canais ----

export async function createChannelAction(_: FormState, d: FormData): Promise<FormState> {
  return response(channels.createChannel(getDb(), await actor(), text(d, "name")), "Canal criado.");
}

export async function renameChannelAction(id: number, _: FormState, d: FormData): Promise<FormState> {
  return response(channels.renameChannel(getDb(), await actor(), id, text(d, "name")), "Canal renomeado.");
}

export async function removeChannelAction(id: number): Promise<void> {
  channels.removeChannel(getDb(), await actor(), id);
  revalidatePath("/", "layout");
}
