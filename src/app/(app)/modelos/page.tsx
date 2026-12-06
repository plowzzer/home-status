import { Suspense } from "react";
import { Trash2 } from "lucide-react";
import { getDb } from "@/db/client";
import { Form } from "@/app/access/form";
import { createTemplateAction, removeTemplateAction, updateTemplateAction } from "@/app/reservation-actions/actions";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { listProperties } from "@/lib/calendar/service";
import { TEMPLATE_FIELDS } from "@/lib/domain/messages";
import { listTemplates, type MessageTemplate } from "@/lib/messages/service";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Templates() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

const textareaClass = "border-input bg-card focus-visible:ring-ring/40 w-full rounded-md border px-3.5 py-2.5 text-sm font-normal outline-none focus-visible:ring-4";

function TemplateFields({ template }: { template?: MessageTemplate }) {
  return (
    <>
      <Field label="Título">
        <TextInput name="title" defaultValue={template?.title} required maxLength={80} placeholder="Boas-vindas" />
      </Field>
      <Field label="Texto">
        <textarea name="text" defaultValue={template?.text} required maxLength={4000} rows={6} className={textareaClass} />
      </Field>
    </>
  );
}

async function Content() {
  const u = await requireAccess("message");
  const role = u.role as Role;
  const db = getDb();
  const canEdit = can(role, "message", "write");
  const properties = listProperties(db, u);
  const result = listTemplates(db, u);
  const templates = result.ok ? result.templates : [];
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Modelos de mensagem</h1>

      <section aria-labelledby="campos" className="bg-card flex flex-col gap-2 rounded-lg border p-4 text-sm">
        <h2 id="campos" className="font-bold">
          Campos disponíveis
        </h2>
        <p className="text-muted-foreground">Escreva o campo entre chaves e ele é trocado pelos dados da reserva. Exemplo: Olá, {"{nome}"}! Sua entrada é {"{entrada}"} às {"{checkin}"}.</p>
        <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[8rem_1fr]">
          {TEMPLATE_FIELDS.map((c) => (
            <div key={c.key} className="contents">
              <dt>
                <code>{`{${c.key}}`}</code>
              </dt>
              <dd className="text-muted-foreground">{c.description}</dd>
            </div>
          ))}
        </dl>
      </section>

      {properties.length === 0 ? <p className="text-muted-foreground text-sm">Cadastre um imóvel para criar modelos.</p> : null}

      {properties.map((p) => {
        const own = templates.filter((m) => m.propertyId === p.id);
        return (
          <section key={p.id} aria-labelledby={`i-${p.id}`} className="flex flex-col gap-3">
            <h2 id={`i-${p.id}`} className="font-bold">
              {p.name}
            </h2>
            {own.length === 0 ? <p className="text-muted-foreground text-sm">Nenhum modelo para este imóvel.</p> : null}
            {own.map((m) => (
              <div key={m.id} className="bg-card flex flex-col gap-3 rounded-lg border p-4">
                {canEdit ? (
                  <>
                    <Form action={updateTemplateAction.bind(null, m.id)} buttonLabel="Salvar modelo" variant="outline">
                      <TemplateFields template={m} />
                    </Form>
                    <form action={removeTemplateAction.bind(null, m.id)}>
                      <Button type="submit" variant="ghost" size="sm">
                        <Trash2 aria-hidden /> Remover modelo
                      </Button>
                    </form>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">{m.title}</p>
                    <p className="text-muted-foreground text-sm whitespace-pre-wrap">{m.text}</p>
                  </>
                )}
              </div>
            ))}
            {canEdit ? (
              <details className="bg-card rounded-lg border p-4">
                <summary className="cursor-pointer text-sm font-semibold">Novo modelo para {p.name}</summary>
                <div className="mt-4">
                  <Form key={`${p.id}-${own.length}`} action={createTemplateAction} buttonLabel="Criar modelo">
                    <input type="hidden" name="property" value={p.id} />
                    <TemplateFields />
                  </Form>
                </div>
              </details>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
