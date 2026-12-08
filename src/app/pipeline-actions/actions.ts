"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import type { FormState } from "@/app/access/state";
import { requireUser } from "@/lib/access/session";
import type { Actor, Failure } from "@/lib/calendar/service";
import * as pipeline from "@/lib/pipeline/service";

// Ações de tela da Esteira. Cada uma só traduz o pedido; quem decide o que é permitido é o serviço.

async function actor(): Promise<Actor> {
  const u = await requireUser();
  return { id: u.id, role: u.role };
}

/** Atualiza a esteira também quando falha: nas ações sem formulário, é o que tira da tela o que já não existe. */
function response(r: { ok: true } | Failure): FormState {
  revalidatePath("/esteira");
  return r.ok ? { done: true } : { error: r.message };
}

export async function saveStageAction(propertyId: number, stageId: number | null, _: FormState, d: FormData): Promise<FormState> {
  const template = String(d.get("template") ?? "");
  const data = { name: String(d.get("name") ?? ""), tasks: String(d.get("tasks") ?? ""), templateId: template ? Number(template) : null };
  return response(pipeline.saveStage(getDb(), await actor(), propertyId, data, stageId ?? undefined));
}

export async function createSuggestedStagesAction(propertyId: number): Promise<void> {
  response(pipeline.createSuggestedStages(getDb(), await actor(), propertyId));
}

export async function moveStageAction(id: number, step: -1 | 1): Promise<void> {
  response(pipeline.moveStage(getDb(), await actor(), id, step));
}

export async function removeStageAction(id: number): Promise<void> {
  response(pipeline.removeStage(getDb(), await actor(), id));
}

export async function moveCardAction(reservationId: number, stageId: number): Promise<void> {
  response(pipeline.moveCard(getDb(), await actor(), reservationId, stageId));
}

export async function setCardClosedAction(reservationId: number, closed: boolean): Promise<void> {
  response(pipeline.setCardClosed(getDb(), await actor(), reservationId, closed));
}

export async function setTaskDoneAction(reservationId: number, taskId: number, done: boolean): Promise<void> {
  response(pipeline.setTaskDone(getDb(), await actor(), reservationId, taskId, done));
}
