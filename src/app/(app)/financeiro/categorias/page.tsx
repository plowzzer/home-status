import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { getDb } from "@/db/client";
import { Form } from "@/app/access/form";
import {
  createCategoryAction,
  removeCategoryAction,
  renameCategoryAction,
} from "@/app/finance-actions/actions";
import { FormDrawer } from "@/components/form-drawer";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { requireAccess } from "@/lib/access/session";
import { listCategories } from "@/lib/finance/service";
import type { FormState } from "@/app/access/state";
import { FinanceNav } from "../shared";
import { PageHeader } from "@/components/page-header";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Categories() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

type Row = { id: number; name: string; note: string | null; rename: (previous: FormState, d: FormData) => Promise<FormState>; remove: (() => Promise<void>) | null };

function NameList({
  id,
  title,
  newLabel,
  create,
  rows,
}: {
  id: string;
  title: string;
  newLabel: string;
  create: (previous: FormState, d: FormData) => Promise<FormState>;
  rows: Row[];
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id={id} className="flex-1 font-bold">
          {title}
        </h2>
        <FormDrawer trigger={<><Plus aria-hidden /> {newLabel}</>} title={newLabel} variant="outline" size="sm">
          <Form action={create} buttonLabel="Criar">
            <Field label="Nome">
              <TextInput name="name" maxLength={60} required />
            </Field>
          </Form>
        </FormDrawer>
      </div>
      <ul className="bg-card divide-y rounded-lg border">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-semibold break-words">{r.name}</p>
              {r.note ? <p className="text-muted-foreground text-xs">{r.note}</p> : null}
            </div>
            <FormDrawer trigger={<><Pencil aria-hidden /> Renomear<span className="sr-only"> {r.name}</span></>} title={`Renomear ${r.name}`} variant="outline" size="sm">
              <Form action={r.rename} buttonLabel="Salvar nome">
                <Field label="Nome">
                  <TextInput name="name" maxLength={60} defaultValue={r.name} required />
                </Field>
              </Form>
            </FormDrawer>
            {r.remove ? (
              <form action={r.remove}>
                <Button type="submit" variant="outline" size="sm">
                  <Trash2 aria-hidden /> Remover<span className="sr-only"> {r.name}</span>
                </Button>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

const SYSTEM_NOTE = {
  rent: 'Usada pelo "recebi o repasse".',
  platform_fee: "O que o canal reteve antes de repassar.",
  refund: "Abate a receita e reabre o saldo da reserva.",
  extra: "Luz, água, limpeza: conta como receita, sem abater o saldo da reserva.",
} as const;

async function Content() {
  const u = await requireAccess("finance");
  const db = getDb();
  const categories = listCategories(db, u);
  if (!categories.ok) notFound();

  const categoryRows = (direction: "in" | "out"): Row[] =>
    categories.categories
      .filter((c) => c.direction === direction)
      .map((c) => ({
        id: c.id,
        name: c.name,
        note: c.system ? SYSTEM_NOTE[c.system] : c.inUse ? "Em uso." : null,
        rename: renameCategoryAction.bind(null, c.id),
        remove: c.system || c.inUse ? null : removeCategoryAction.bind(null, c.id),
      }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Financeiro" trail={[{ label: "Financeiro", href: "/financeiro" }, { label: "Categorias" }]} />
      <FinanceNav current="/financeiro/categorias" />
      <NameList id="saidas" title="Categorias de saída" newLabel="Nova categoria de saída" create={createCategoryAction.bind(null, "out")} rows={categoryRows("out")} />
      <NameList id="entradas" title="Categorias de entrada" newLabel="Nova categoria de entrada" create={createCategoryAction.bind(null, "in")} rows={categoryRows("in")} />
    </div>
  );
}
