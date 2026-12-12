import { z } from "zod";
import type { Db } from "@/db/client";
import type { Actor } from "@/lib/calendar/service";

export type Context = { db: Db; actor: Actor; now: Date };

export type Tool = {
  name: string;
  /** "write" só aparece para conexões de leitura e gravação. */
  level: "read" | "write";
  title: string;
  description: string;
  input: z.ZodObject;
  run: (context: Context, args: never) => unknown;
};

export const tool = <T extends z.ZodRawShape>(d: Omit<Tool, "input" | "run"> & { input: T; run: (context: Context, args: z.output<z.ZodObject<T>>) => unknown }): Tool => ({
  ...d,
  input: z.object(d.input),
  run: d.run as Tool["run"],
});

/** Erro que volta ao Claude como resposta da ferramenta, com a mensagem das telas. */
export class ToolError extends Error {}

export function must<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new ToolError((r as { message?: string }).message ?? "Não foi possível concluir.");
  return r as Extract<T, { ok: true }>;
}

export const id = z.number().int().positive();
export const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Data AAAA-MM-DD");
export const time = z.string().describe("Horário HH:MM");
export const cents = z.number().int().describe("Valor em centavos de real");
