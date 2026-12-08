"use client";

import { useMemo, useState } from "react";
import { TriangleAlert, UserPlus, X } from "lucide-react";
import { MaskedInput } from "@/components/masked-input";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { matchesName } from "@/lib/domain/search";

type Option = { id: number; name: string; doNotAcceptAgain: boolean };

const MAX_SUGGESTIONS = 6;

/**
 * Escolhe o Cliente de uma reserva: busca por nome entre os cadastrados ou cria um novo na hora.
 * Não detecta duplicados sozinho: quem decide é você. Envia "customer" (id) ou "new_name"/"new_phone"/"new_email".
 * Recebe só id, nome e a marca: contato e documento nunca vão para o navegador aqui.
 */
export function CustomerPicker({ options, initial = null, allowNew = true }: { options: Option[]; initial?: number | null; allowNew?: boolean }) {
  const [chosen, setChosen] = useState<number | null>(initial);
  const [search, setSearch] = useState("");
  const [creatingNew, setCreatingNew] = useState(false);
  const current = options.find((o) => o.id === chosen) ?? null;
  const suggestions = useMemo(() => (search.trim() ? options.filter((o) => matchesName(o.name, search)).slice(0, MAX_SUGGESTIONS) : []), [options, search]);

  if (current) {
    return (
      <div key="chosen" className="flex flex-col gap-2">
        <span className="text-sm font-semibold">Cliente</span>
        <input type="hidden" name="customer" value={current.id} />
        <div className="bg-muted flex items-center gap-2 rounded-md px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 truncate font-semibold">{current.name}</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => setChosen(null)}>
            <X aria-hidden /> Trocar
          </Button>
        </div>
        {current.doNotAcceptAgain ? <DoNotAcceptWarning name={current.name} /> : null}
      </div>
    );
  }

  if (creatingNew) {
    return (
      <div key="new" className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 text-sm font-semibold">Novo cliente</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => setCreatingNew(false)}>
            <X aria-hidden /> Cancelar
          </Button>
        </div>
        <Field label="Nome">
          <TextInput name="new_name" defaultValue={search} maxLength={120} required autoFocus />
        </Field>
        <Field label="Telefone (opcional)">
          <MaskedInput mask="phone" name="new_phone" type="tel" maxLength={200} />
        </Field>
        <Field label="E-mail (opcional)">
          <TextInput name="new_email" inputMode="email" maxLength={200} />
        </Field>
      </div>
    );
  }

  return (
    <div key="search" className="flex flex-col gap-2">
      <input type="hidden" name="customer" value="" />
      <Field label="Cliente (opcional)" hint="Busque pelo nome. Sem cliente, a reserva fica só com as datas.">
        <TextInput type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Digite parte do nome" autoComplete="off" />
      </Field>
      {search.trim() ? (
        <ul className="bg-card flex flex-col rounded-md border text-sm" aria-label="Clientes encontrados">
          {suggestions.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                className="hover:bg-secondary flex w-full items-center gap-2 px-3 py-2 text-left"
                onClick={() => {
                  setChosen(o.id);
                  setSearch("");
                }}
              >
                <span className="min-w-0 flex-1 truncate">{o.name}</span>
                {o.doNotAcceptAgain ? (
                  <span className="text-destructive flex shrink-0 items-center gap-1 text-xs font-semibold">
                    <TriangleAlert className="size-3.5" aria-hidden /> não aceitar de novo
                  </span>
                ) : null}
              </button>
            </li>
          ))}
          {suggestions.length === 0 ? <li className="text-muted-foreground px-3 py-2">Nenhum cliente com esse nome.</li> : null}
          {allowNew ? (
            <li className="border-t">
              <button type="button" className="text-primary hover:bg-secondary flex w-full items-center gap-2 px-3 py-2 text-left font-semibold" onClick={() => setCreatingNew(true)}>
                <UserPlus className="size-4" aria-hidden /> Cadastrar &ldquo;{search.trim()}&rdquo; como novo cliente
              </button>
            </li>
          ) : null}
        </ul>
      ) : allowNew ? (
        <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setCreatingNew(true)}>
          <UserPlus aria-hidden /> Novo cliente
        </Button>
      ) : null}
    </div>
  );
}

export function DoNotAcceptWarning({ name }: { name: string }) {
  return (
    <p role="alert" className="text-destructive flex items-start gap-2 text-sm font-semibold">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {name} está marcado como &ldquo;não aceitar de novo&rdquo;. Você ainda pode lançar a reserva.
    </p>
  );
}
