"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import type { FormState } from "@/app/access/state";
import { requireUser } from "@/lib/access/session";
import type { Actor, Failure } from "@/lib/calendar/service";
import * as channels from "@/lib/channels/service";

// Ações de tela das Configurações. Cada uma só traduz o formulário; quem decide o que é permitido é o serviço.

const text = (d: FormData, field: string) => String(d.get(field) ?? "").trim();

async function actor(): Promise<Actor> {
  const u = await requireUser();
  return { id: u.id, role: u.role };
}

function response(r: { ok: true } | Failure, warning: string): FormState {
  if (!r.ok) return { error: r.message };
  revalidatePath("/", "layout");
  return { warning, done: true };
}

export async function createChannelAction(_: FormState, d: FormData): Promise<FormState> {
  return response(channels.createChannel(getDb(), await actor(), text(d, "name"), text(d, "icon") || undefined), "Canal criado.");
}

export async function updateChannelAction(id: number, _: FormState, d: FormData): Promise<FormState> {
  return response(channels.updateChannel(getDb(), await actor(), id, { name: text(d, "name"), icon: text(d, "icon") || undefined }), "Canal salvo.");
}

export async function setChannelActiveAction(id: number, active: boolean): Promise<FormState> {
  return response(channels.setChannelActive(getDb(), await actor(), id, active), active ? "Canal ativado." : "Canal desativado.");
}

export async function removeChannelAction(id: number): Promise<FormState> {
  return response(channels.removeChannel(getDb(), await actor(), id), "Canal removido.");
}
