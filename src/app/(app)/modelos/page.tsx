import { Suspense } from "react";
import Link from "next/link";
import { Braces, Plus } from "lucide-react";
import { getDb } from "@/db/client";
import { removeTemplateAction } from "@/app/reservation-actions/actions";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormDrawer } from "@/components/form-drawer";
import { buttonVariants } from "@/components/ui/button";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { listProperties } from "@/lib/calendar/service";
import { TEMPLATE_FIELDS } from "@/lib/domain/messages";
import { listTemplates } from "@/lib/messages/service";
import { PageHeader } from "@/components/page-header";
import { MessageText } from "./message-text";
import { TemplateMenu } from "./template-menu";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Templates() {
  return (
    <Suspense>
      <Content />
    </Suspense>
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
          canEdit && properties.length > 0 && {
            label: "Novo modelo",
            icon: <Plus aria-hidden />,
            href: "/modelos/novo",
            element: (
              <Link href="/modelos/novo" className={buttonVariants({ size: "pill" })}>
                <Plus aria-hidden /> Novo modelo
              </Link>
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
            {own.length > 0 ? (
              <ul className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
                {own.map((m) => (
                  <li key={m.id}>
                    <Card>
                      <CardHeader className="items-center">
                        <CardTitle className="font-semibold wrap-break-word">
                          <h3>{m.title}</h3>
                        </CardTitle>
                        {canEdit ? (
                          <CardAction>
                            <TemplateMenu id={m.id} title={m.title} remove={removeTemplateAction.bind(null, m.id)} />
                          </CardAction>
                        ) : null}
                      </CardHeader>
                      <CardContent>
                        <MessageText text={m.text} />
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
