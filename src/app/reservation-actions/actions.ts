"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { parseCurrency } from "@/lib/domain/money";
import { requireUser } from "@/lib/access/session";
import type { Failure, Actor } from "@/lib/calendar/service";
import { registerCancellation, updateStay } from "@/lib/calendar/service";
import * as customers from "@/lib/customers/service";
import * as guests from "@/lib/guests/service";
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
  const texts = Object.fromEntries(customers.CUSTOMER_TEXT_FIELDS.map((f) => [f, text(d, f)]));
  return {
    ...(texts as Omit<customers.CustomerData, "name" | "doNotAcceptAgain">),
    name: text(d, "name"),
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

// ---- Lista de hóspedes ----

const parsePerson = (d: FormData) => ({ name: text(d, "name"), document: text(d, "document"), birthDate: text(d, "birthDate") });

export async function addCompanionAction(reservationId: number, _: FormState, d: FormData): Promise<FormState> {
  return response(guests.addCompanion(getDb(), await actor(), reservationId, parsePerson(d)), "Acompanhante adicionado.");
}

export async function updateCompanionAction(id: number, _: FormState, d: FormData): Promise<FormState> {
  return response(guests.updateCompanion(getDb(), await actor(), id, parsePerson(d)), "Acompanhante atualizado.");
}

export async function removeCompanionAction(id: number): Promise<void> {
  guests.removeCompanion(getDb(), await actor(), id);
  revalidatePath("/", "layout");
}

export async function repeatCompanionsAction(reservationId: number): Promise<void> {
  guests.repeatPreviousCompanions(getDb(), await actor(), reservationId);
  revalidatePath("/", "layout");
}

export async function saveStayDetailsAction(reservationId: number, _: FormState, d: FormData): Promise<FormState> {
  const r = guests.saveStayDetails(getDb(), await actor(), reservationId, {
    carPlate: text(d, "car_plate"),
    carModel: text(d, "car_model"),
    customerNotStaying: d.get("not_staying") === "on",
    guests: d.has("guests") ? Number(d.get("guests")) : undefined,
  });
  return response(r, "Lista de hóspedes atualizada.");
}

export async function setReservationCodeAction(reservationId: number, _: FormState, d: FormData): Promise<FormState> {
  return response(reservations.setReservationCode(getDb(), await actor(), reservationId, text(d, "external_code")), "Código da reserva salvo.");
}

export async function updateStayAction(reservationId: number, _: FormState, d: FormData): Promise<FormState> {
  const dates = d.getAll("due").map(String);
  if (d.get("is_monthly") === "on" && !dates.length) return { error: "Acrescente uma parcela ou desmarque o pagamento mensal." };
  const amounts = d.getAll("due_amount").map((v) => parseCurrency(String(v)));
  if (amounts.some((a) => a === null)) return { error: "Informe o valor de cada parcela no formato 3.000,00." };
  const gross = dates.length ? 0 : parseCurrency(text(d, "amount"));
  if (gross === null) return { error: "Informe o valor no formato 1.234,56." };
  const monthly = text(d, "monthly") === "" ? 0 : parseCurrency(text(d, "monthly"));
  if (monthly === null) return { error: "Informe o valor do mês no formato 3.000,00, ou deixe em branco." };
  const r = updateStay(getDb(), await actor(), reservationId, {
    checkOut: text(d, "checkOut"),
    grossAmountCents: gross,
    monthlyAmountCents: monthly,
    installments: dates.map((dueDate, i) => ({ dueDate, amountCents: amounts[i] ?? 0 })),
  });
  return response(r, "Reserva atualizada.");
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
  // Os campos desconhecidos já são avisados na própria tela, enquanto se escreve.
  if (!r.ok) return { error: r.message };
  revalidatePath("/", "layout");
  redirect("/modelos");
}

export async function updateTemplateAction(id: number, _: FormState, d: FormData): Promise<FormState> {
  const r = messages.updateTemplate(getDb(), await actor(), id, { title: text(d, "title"), text: text(d, "text") });
  if (!r.ok) return { error: r.message };
  revalidatePath("/", "layout");
  redirect("/modelos");
}

export async function removeTemplateAction(id: number): Promise<void> {
  messages.removeTemplate(getDb(), await actor(), id);
  revalidatePath("/", "layout");
}
