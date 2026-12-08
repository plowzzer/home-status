import { Suspense } from "react";
import { Braces, Pencil, Plus, Trash2 } from "lucide-react";
import { getDb } from "@/db/client";
import { Form } from "@/app/access/form";
import { createTemplateAction, removeTemplateAction, updateTemplateAction } from "@/app/reservation-actions/actions";
import { Button } from "@/components/ui/button";
import { FormDrawer } from "@/components/form-drawer";
import { Field, TextInput } from "@/components/ui/field";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { listProperties } from "@/lib/calendar/service";
import { TEMPLATE_FIELDS } from "@/lib/domain/messages";
import { listTemplates, type MessageTemplate } from "@/lib/messages/service";
import { PageHeader } from "@/components/page-header";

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

function AvailableFields() {
  return (
    <div className="flex flex-col gap-4 text-sm">
      <p className="text-muted-foreground">Escreva o campo entre chaves e ele é trocado pelos dados da reserva. Exemplo: Olá, {"{nome}"}! Sua entrada é {"{entrada}"} às {"{checkin}"}.</p>
      <dl className="flex flex-col gap-3">
        {TEMPLATE_FIELDS.map((c) => (
          <div key={c.key}>
            <dt>
              <code className="font-semibold">{`{${c.key}}`}</code>
            </dt>
            <dd className="text-muted-foreground">{c.description}</dd>
          </div>
        ))}
      </dl>
    </div>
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
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Modelos de mensagem"
        trail={[{ label: "Modelos de mensagem" }]}
        actions={[
          {
            label: "Campos disponíveis",
            icon: <Braces aria-hidden />,
            element: (
              <FormDrawer trigger={<><Braces aria-hidden /> Campos disponíveis</>} title="Campos disponíveis" variant="outline">
                <AvailableFields />
              </FormDrawer>
            ),
          },
        ]}
      />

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
              <div key={m.id} className="bg-card flex flex-col gap-2 rounded-lg border p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 flex-1 font-semibold">{m.title}</p>
                  {canEdit ? (
                    <>
                      <FormDrawer trigger={<><Pencil aria-hidden /> Editar</>} title={`Editar modelo: ${m.title}`} variant="outline" size="sm">
                        <Form action={updateTemplateAction.bind(null, m.id)} buttonLabel="Salvar modelo">
                          <TemplateFields template={m} />
                        </Form>
                      </FormDrawer>
                      <form action={removeTemplateAction.bind(null, m.id)}>
                        <Button type="submit" variant="outline" size="sm">
                          <Trash2 aria-hidden /> Remover
                        </Button>
                      </form>
                    </>
                  ) : null}
                </div>
                <p className="text-muted-foreground whitespace-pre-wrap">{m.text}</p>
              </div>
            ))}
            {canEdit ? (
              <div>
                <FormDrawer trigger={<><Plus aria-hidden /> Novo modelo para {p.name}</>} title={`Novo modelo: ${p.name}`} description="Use os campos entre chaves para preencher com os dados da reserva." variant="outline" size="sm">
                  <Form action={createTemplateAction} buttonLabel="Criar modelo">
                    <input type="hidden" name="property" value={p.id} />
                    <TemplateFields />
                  </Form>
                </FormDrawer>
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
