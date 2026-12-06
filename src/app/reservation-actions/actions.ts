"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { parseCurrency } from "@/lib/domain/money";
import { requireUser } from "@/lib/access/session";
import type { Failure, Actor } from "@/lib/calendar/service";
import { registerCancellation } from "@/lib/calendar/service";
import * as customers from "@/lib/customers/service";
import * as messages from "@/lib/messages/service";
import * as reservations from "@/lib/reservations/service";
import type { FormState } from "@/app/access/state";

// Ações de tela da Fase 3: clientes, desistência, anotações e modelos de mensagem.
// Cada uma só traduz o formulário; quem decide o que é permitido é o serviço.

const text = (d: FormData, field: string) => String(d.get(field) ?? "").trim();

async function actor(): Promise<Actor> {
  const u = await requireUser();
  return { id: u.id, role: u.role };
}

function response(r: { ok: true; warning?: string } | Failure, warning: string): FormState {
  if (!r.ok) return { error: r.message };
  revalidatePath("/", "layout");
  return r.warning ? { warning: `${warning} ${r.warning}` } : { warning, done: true };
}

// ---- Clientes ----

function parseCustomer(d: FormData): customers.CustomerData {
  return {
    name: text(d, "name"),
    contact: text(d, "contact"),
    document: text(d, "document"),
    remarks: text(d, "remarks"),
    doNotAcceptAgain: d.get("do_not_accept") === "on",
  };
}

export async function createCustomerAction(_: FormState, d: FormData): Promise<FormState> {
  return response(customers.createCustomer(getDb(), await actor(), parseCustomer(d)), "Cliente cadastrado.");
}

export async function updateCustomerAction(id: number, _: FormState, d: FormData): Promise<FormState> {
  return response(customers.updateCustomer(getDb(), await actor(), id, parseCustomer(d)), "Cliente atualizado.");
}

export async function linkCustomerAction(reservationId: number, _: FormState, d: FormData): Promise<FormState> {
  const gross = text(d, "customer");
  const customerId = gross === "" ? null : Number(gross);
  if (customerId !== null && !Number.isInteger(customerId)) return { error: "Escolha um cliente da lista." };
  return response(customers.linkCustomer(getDb(), await actor(), reservationId, customerId), customerId === null ? "Cliente removido da reserva." : "Cliente da reserva atualizado.");
}

// ---- Desistência e anotações ----

export async function registerCancellationAction(reservationId: number, _: FormState, d: FormData): Promise<FormState> {
  const retainedText = text(d, "retained");
  const retained = retainedText === "" ? 0 : parseCurrency(retainedText);
  if (retained === null) return { error: "Informe o valor retido no formato 250,00." };
  const r = registerCancellation(getDb(), await actor(), reservationId, {
    cancelledBy: text(d, "cancelledBy"),
    date: text(d, "date"),
    retainedAmountCents: retained,
  });
  return response(r, "Desistência registrada. As datas estão livres.");
}

export async function addNoteAction(reservationId: number, _: FormState, d: FormData): Promise<FormState> {
  return response(reservations.addNote(getDb(), await actor(), reservationId, text(d, "text")), "Anotação salva.");
}

export async function removeNoteAction(id: number): Promise<void> {
  reservations.removeNote(getDb(), await actor(), id);
  revalidatePath("/", "layout");
}

// ---- Modelos de mensagem ----

export async function createTemplateAction(_: FormState, d: FormData): Promise<FormState> {
  const r = messages.createTemplate(getDb(), await actor(), {
    propertyId: Number(text(d, "property")),
    title: text(d, "title"),
    text: text(d, "text"),
  });
  return response(r, "Modelo criado.");
}

export async function updateTemplateAction(id: number, _: FormState, d: FormData): Promise<FormState> {
  return response(messages.updateTemplate(getDb(), await actor(), id, { title: text(d, "title"), text: text(d, "text") }), "Modelo atualizado.");
}

export async function removeTemplateAction(id: number): Promise<void> {
  messages.removeTemplate(getDb(), await actor(), id);
  revalidatePath("/", "layout");
}
