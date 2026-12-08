import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { createTemplateAction } from "@/app/reservation-actions/actions";
import { PageHeader } from "@/components/page-header";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { listProperties } from "@/lib/calendar/service";
import { listTemplates } from "@/lib/messages/service";
import { TemplateEditor } from "../template-editor";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function NewTemplate({ searchParams }: PageProps<"/modelos/novo">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

/** `?de=<id>` duplica: o formulário abre preenchido e nada é criado até salvar. */
async function Content({ searchParams }: Pick<PageProps<"/modelos/novo">, "searchParams">) {
  const u = await requireAccess("message");
  if (!can(u.role as Role, "message", "write")) notFound();
  const db = getDb();
  const properties = listProperties(db, u).map((p) => ({ id: p.id, name: p.name }));
  const { de } = await searchParams;
  const result = listTemplates(db, u);
  const source = de && result.ok ? result.templates.find((m) => m.id === Number(de)) : undefined;
  if (de && !source) notFound();
  const title = source ? "Duplicar modelo" : "Novo modelo";
  const suffix = " (cópia)";
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={title} trail={[{ label: "Modelos de mensagem", href: "/modelos" }, { label: title }]} />
      {properties.length === 0 ? (
        <p className="text-muted-foreground text-sm">Cadastre um imóvel para criar modelos.</p>
      ) : (
        <TemplateEditor
          key={source?.id ?? "new"}
          action={createTemplateAction}
          buttonLabel="Criar modelo"
          properties={properties}
          initial={source ? { propertyId: source.propertyId, title: `${source.title.slice(0, 80 - suffix.length)}${suffix}`, text: source.text } : undefined}
        />
      )}
    </div>
  );
}
