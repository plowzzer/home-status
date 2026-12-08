import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { updateTemplateAction } from "@/app/reservation-actions/actions";
import { PageHeader } from "@/components/page-header";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { listProperties } from "@/lib/calendar/service";
import { listTemplates } from "@/lib/messages/service";
import { TemplateEditor } from "../template-editor";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function EditTemplate({ params }: PageProps<"/modelos/[id]">) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<PageProps<"/modelos/[id]">, "params">) {
  const u = await requireAccess("message");
  if (!can(u.role as Role, "message", "write")) notFound();
  const db = getDb();
  const { id } = await params;
  const result = listTemplates(db, u);
  const template = result.ok ? result.templates.find((m) => m.id === Number(id)) : undefined;
  if (!template) notFound();
  const property = listProperties(db, u, { includeInactive: true }).find((p) => p.id === template.propertyId);
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Editar modelo" trail={[{ label: "Modelos de mensagem", href: "/modelos" }, { label: template.title }]} description={property?.name} />
      {/* Remonta quando o modelo muda: o aviso de campos desconhecidos parte do texto salvo. */}
      <TemplateEditor key={`${template.id}:${template.text}`} action={updateTemplateAction.bind(null, template.id)} buttonLabel="Salvar modelo" initial={template} />
    </div>
  );
}
