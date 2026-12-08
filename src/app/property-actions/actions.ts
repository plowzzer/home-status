"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import type { FormState } from "@/app/access/state";
import { requireUser } from "@/lib/access/session";
import type { Actor, Failure } from "@/lib/calendar/service";
import { AMENITY_CATEGORIES } from "@/lib/domain/amenities";
import { COUNT_FIELDS, EMPTY_SHEET, type SheetInfo } from "@/lib/domain/property-sheet";
import * as photos from "@/lib/photos/service";
import * as sheet from "@/lib/property-sheet/service";

// Ações de tela da Ficha do imóvel. Cada uma só traduz o formulário; quem decide o que é permitido é o serviço.

const text = (d: FormData, field: string) => String(d.get(field) ?? "").trim();

async function actor(): Promise<Actor> {
  const u = await requireUser();
  return { id: u.id, role: u.role };
}

function response(r: { ok: true } | Failure): FormState {
  if (!r.ok) return { error: r.message };
  revalidatePath("/", "layout");
  return { done: true };
}

/** Cada painel envia só os próprios campos; o que não veio no formulário não muda. */
export async function updateSheetAction(propertyId: number, _: FormState, d: FormData): Promise<FormState> {
  const data: Record<string, string | number | null> = {};
  for (const field of Object.keys(EMPTY_SHEET) as (keyof SheetInfo)[]) {
    if (!d.has(field)) continue;
    const value = text(d, field);
    data[field] = field in COUNT_FIELDS ? (value === "" ? null : Number(value.replace(",", "."))) : value;
  }
  return response(sheet.updateSheet(getDb(), await actor(), propertyId, data as Partial<SheetInfo>));
}

/** Campos "status:<ref>" e "note:<ref>", em que ref é a chave da lista pronta ou "#id" de um item acrescentado. */
export async function saveAmenitiesAction(propertyId: number, _: FormState, d: FormData): Promise<FormState> {
  const refs = [
    ...AMENITY_CATEGORIES.flatMap((c) => Object.keys(c.items)),
    ...[...d.keys()].filter((k) => k.startsWith("status:#")).map((k) => k.slice("status:".length)),
  ];
  const marks = refs
    .filter((ref) => d.has(`status:${ref}`))
    .map((ref) => ({
      key: ref.startsWith("#") ? null : ref,
      id: ref.startsWith("#") ? Number(ref.slice(1)) : null,
      status: text(d, `status:${ref}`),
      note: text(d, `note:${ref}`),
    }));
  return response(sheet.saveAmenities(getDb(), await actor(), propertyId, marks));
}

export async function addAmenityAction(propertyId: number, _: FormState, d: FormData): Promise<FormState> {
  return response(sheet.addAmenity(getDb(), await actor(), propertyId, { category: text(d, "category"), name: text(d, "name"), note: text(d, "note") }));
}

export async function removeAmenityAction(id: number): Promise<void> {
  sheet.removeAmenity(getDb(), await actor(), id);
  revalidatePath("/", "layout");
}

export async function updatePhotoAction(id: number, _: FormState, d: FormData): Promise<FormState> {
  return response(photos.updatePhoto(getDb(), await actor(), id, { caption: text(d, "caption"), cover: d.has("cover") }));
}

export async function removePhotoAction(id: number): Promise<void> {
  photos.removePhoto(getDb(), await actor(), id);
  revalidatePath("/", "layout");
}
