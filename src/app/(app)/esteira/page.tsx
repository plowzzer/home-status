import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ArrowRight, Pencil, Plus, Trash2 } from "lucide-react";
import { getDb } from "@/db/client";
import { Form } from "@/app/access/form";
import { createSuggestedStagesAction, moveStageAction, removeStageAction, saveStageAction, setCardClosedAction } from "@/app/pipeline-actions/actions";
import { Field, SelectInput, TextInput } from "@/components/ui/field";
import { FormDrawer } from "@/components/form-drawer";
import { PageHeader } from "@/components/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { can, type Role } from "@/lib/access/policies";
import { requireAccess } from "@/lib/access/session";
import { listProperties, todayOf } from "@/lib/calendar/service";
import { formatShortPeriod } from "@/lib/domain/reservation-summary";
import { listTemplates, type MessageTemplate } from "@/lib/messages/service";
import { getBoard, type Stage } from "@/lib/pipeline/service";
import { Board } from "./board";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function PipelinePage({ searchParams }: PageProps<"/esteira">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const textareaClass = "border-input bg-card focus-visible:ring-ring/40 w-full rounded-md border px-3.5 py-2.5 text-sm font-normal outline-none focus-visible:ring-4";

function StageFields({ stage, templates }: { stage?: Stage; templates: MessageTemplate[] }) {
  return (
    <>
      <Field label="Nome da etapa">
        <TextInput name="name" defaultValue={stage?.name} required maxLength={40} placeholder="Antes da chegada" />
      </Field>
      <Field label="Tarefas (uma por linha)">
        <textarea name="tasks" defaultValue={stage?.tasks.map((t) => t.title).join("\n")} rows={5} className={textareaClass} />
      </Field>
      <Field label="Modelo de mensagem (opcional)">
        <SelectInput name="template" defaultValue={stage?.templateId ?? ""}>
          <option value="">Nenhuma</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </SelectInput>
      </Field>
    </>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/esteira">, "searchParams">) {
  const u = await requireAccess("pipeline");
  const role = u.role as Role;
  const db = getDb();
  const properties = listProperties(db, u);
  const { imovel } = await searchParams;
  const property = properties.find((p) => p.id === Number(imovel)) ?? properties[0];

  if (!property) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Esteira" trail={[{ label: "Esteira" }]} />
        <p className="text-muted-foreground">Nenhum imóvel ainda.</p>
      </div>
    );
  }

  const board = getBoard(db, u, property.id, todayOf(new Date()));
  if (!board.ok) notFound();
  const { stages, cards, closed } = board;
  const canEdit = can(role, "pipeline_setup", "write");
  const result = listTemplates(db, u, property.id);
  const templates = result.ok ? result.templates : [];

  const stageTools = Object.fromEntries(
    canEdit
      ? stages.map((s, i) => [
          s.id,
          <FormDrawer
            key={s.id}
            title={`Editar etapa: ${s.name}`}
            triggerClassName={buttonVariants({ variant: "ghost", size: "icon" })}
            trigger={<><Pencil aria-hidden /><span className="sr-only">Editar etapa {s.name}</span></>}
          >
            <div className="flex flex-col gap-6">
              <Form action={saveStageAction.bind(null, property.id, s.id)} buttonLabel="Salvar etapa">
                <StageFields stage={s} templates={templates} />
              </Form>
              <div className="flex flex-wrap gap-2 border-t pt-4">
                <form action={moveStageAction.bind(null, s.id, -1)}>
                  <Button type="submit" size="sm" variant="outline" disabled={i === 0}>
                    <ArrowLeft aria-hidden /> Antes
                  </Button>
                </form>
                <form action={moveStageAction.bind(null, s.id, 1)}>
                  <Button type="submit" size="sm" variant="outline" disabled={i === stages.length - 1}>
                    Depois <ArrowRight aria-hidden />
                  </Button>
                </form>
                <form action={removeStageAction.bind(null, s.id)} className="ml-auto">
                  <Button type="submit" size="sm" variant="destructive">
                    <Trash2 aria-hidden /> Remover etapa
                  </Button>
                </form>
              </div>
              <p className="text-muted-foreground text-sm">Ao remover, as reservas desta etapa voltam para a primeira e as marcações das tarefas são apagadas.</p>
            </div>
          </FormDrawer>,
        ])
      : [],
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Esteira"
        trail={[{ label: "Esteira", href: "/esteira" }, { label: property.name }]}
        description="Cada reserva é um cartão que anda pelas etapas do imóvel."
        actions={[
          canEdit && {
            label: "Nova etapa",
            icon: <Plus aria-hidden />,
            element: (
              <FormDrawer trigger={<><Plus aria-hidden /> Nova etapa</>} title="Nova etapa" description={`Entra no fim da esteira de ${property.name}.`}>
                <Form action={saveStageAction.bind(null, property.id, null)} buttonLabel="Criar etapa">
                  <StageFields templates={templates} />
                </Form>
              </FormDrawer>
            ),
          },
        ]}
      />

      {properties.length > 1 ? (
        <nav aria-label="Imóveis" className="flex flex-wrap gap-2">
          {properties.map((p) => (
            <Link key={p.id} href={`/esteira?imovel=${p.id}`} aria-current={p.id === property.id ? "page" : undefined} className={buttonVariants({ variant: p.id === property.id ? "default" : "outline" })}>
              {p.name}
            </Link>
          ))}
        </nav>
      ) : null}

      {stages.length === 0 ? (
        <div className="bg-card flex flex-col items-start gap-3 rounded-2xl border p-5">
          <p className="text-muted-foreground">
            {canEdit ? "Este imóvel ainda não tem esteira. Comece pela sugestão e mude o que quiser, ou crie as etapas em “Nova etapa”." : "Este imóvel ainda não tem esteira. Peça ao Dono."}
          </p>
          {canEdit ? (
            <form action={createSuggestedStagesAction.bind(null, property.id)}>
              <Button type="submit" size="pill">
                Usar a esteira sugerida
              </Button>
            </form>
          ) : null}
        </div>
      ) : (
        // O quadro sai da coluna central e usa a largura toda da área de conteúdo (o `main` é o container das unidades cqw).
        <div className="mx-[calc(50%-50cqw)]">
          {/* A chave recomeça o quadro ao trocar de imóvel. */}
          <Board key={property.id} stages={stages} cards={cards} stageTools={stageTools} />
        </div>
      )}

      {closed.length > 0 ? (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">Encerradas ({closed.length})</summary>
          <ul className="bg-card mt-2 divide-y rounded-lg border">
            {closed.map((c) => (
              <li key={c.reservationId} className="flex flex-wrap items-center gap-2 p-3">
                <Link href={`/reservas/${c.reservationId}`} className="min-w-0 flex-1 font-semibold underline-offset-4 hover:underline">
                  {c.customerName ?? "Sem cliente"} · {formatShortPeriod(c.checkIn, c.checkOut)}
                </Link>
                <form action={setCardClosedAction.bind(null, c.reservationId, false)}>
                  <Button type="submit" size="sm" variant="outline">
                    Reabrir
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
