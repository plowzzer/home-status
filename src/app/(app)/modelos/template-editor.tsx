"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { CircleAlert } from "lucide-react";
import { Form } from "@/app/access/form";
import type { FormState } from "@/app/access/state";
import { buttonVariants } from "@/components/ui/button";
import { Field, SelectInput, TextInput } from "@/components/ui/field";
import { TEMPLATE_FIELDS, unknownFields } from "@/lib/domain/messages";

type Props = {
  action: (previous: FormState, data: FormData) => Promise<FormState>;
  buttonLabel: string;
  /** Só na criação: o imóvel de um modelo que já existe não muda. */
  properties?: { id: number; name: string }[];
  initial?: { propertyId?: number; title?: string; text?: string };
};

/** O formulário de um modelo, com os campos da reserva ao lado: um clique põe o campo onde está o cursor. */
export function TemplateEditor({ action, buttonLabel, properties, initial = {} }: Props) {
  const [text, setText] = useState(initial.text ?? "");
  const root = useRef<HTMLDivElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const unknown = unknownFields(text);

  // O Next guarda a página escondida ao navegar: sem isto, voltar aqui mostraria o que já foi salvo ou abandonado.
  useLayoutEffect(() => {
    const element = root.current;
    return () => element?.querySelector("form")?.reset();
  }, []);

  function insert(key: string) {
    const t = textarea.current;
    if (!t) return;
    t.focus();
    t.setRangeText(`{${key}}`, t.selectionStart, t.selectionEnd, "end");
    setText(t.value);
  }

  return (
    <div ref={root} onReset={() => setText(initial.text ?? "")} className="flex flex-col gap-2">
      <Form action={action} buttonLabel={buttonLabel}>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex flex-col gap-4">
            {properties ? (
              <Field label="Imóvel">
                <SelectInput name="property" required defaultValue={initial.propertyId ?? (properties.length === 1 ? properties[0].id : "")}>
                  <option value="" disabled>
                    Escolha o imóvel
                  </option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </SelectInput>
              </Field>
            ) : null}
            <Field label="Título">
              <TextInput name="title" defaultValue={initial.title} required maxLength={80} placeholder="Boas-vindas" />
            </Field>
            <Field label="Texto">
              <textarea
                ref={textarea}
                name="text"
                defaultValue={initial.text}
                onChange={(e) => setText(e.target.value)}
                required
                maxLength={4000}
                rows={16}
                className="border-input bg-card focus-visible:ring-ring/40 w-full rounded-md border px-3.5 py-2.5 text-sm font-normal outline-none focus-visible:ring-4"
              />
            </Field>
            {unknown.length > 0 ? (
              <p role="status" className="text-destructive flex items-start gap-2 text-sm font-semibold">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                Estes campos não existem e vão aparecer como estão: {unknown.map((c) => `{${c}}`).join(", ")}.
              </p>
            ) : null}
          </div>

          <section aria-labelledby="available-fields" className="bg-card flex flex-col gap-3 rounded-lg border p-4 text-sm">
            <h2 id="available-fields" className="font-bold">
              Campos disponíveis
            </h2>
            <p className="text-muted-foreground">Clique num campo para colocá-lo no texto. Ele é trocado pelos dados da reserva.</p>
            <ul className="-mx-2 flex max-h-96 flex-col overflow-y-auto">
              {TEMPLATE_FIELDS.map((c) => (
                <li key={c.key}>
                  <button type="button" onClick={() => insert(c.key)} className="hover:bg-muted focus-visible:ring-ring/40 flex w-full flex-col rounded-md px-2 py-1.5 text-left outline-none focus-visible:ring-4">
                    <code className="font-semibold">{`{${c.key}}`}</code>
                    <span className="text-muted-foreground">{c.description}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </Form>
      <Link href="/modelos" className={buttonVariants({ variant: "ghost", size: "sm", className: "self-center" })}>
        Cancelar
      </Link>
    </div>
  );
}
