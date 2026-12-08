import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Pencil, Plus, Power, PowerOff, Trash2 } from "lucide-react";
import { getDb } from "@/db/client";
import { Form } from "@/app/access/form";
import { createChannelAction, removeChannelAction, setChannelActiveAction, updateChannelAction } from "@/app/settings-actions/actions";
import { ChannelIcon } from "@/components/channel-icon";
import { FormDrawer } from "@/components/form-drawer";
import { Field, TextInput } from "@/components/ui/field";
import { requireAccess } from "@/lib/access/session";
import { listChannelsWithUse } from "@/lib/channels/service";
import { CHANNEL_ICONS, DEFAULT_CHANNEL_ICON } from "@/lib/domain/channel-icons";
import { SettingsTabs } from "../tabs";
import { RowAction } from "./row-action";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function Channels() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

function ChannelFields({ name, icon = DEFAULT_CHANNEL_ICON }: { name?: string; icon?: string }) {
  return (
    <>
      <Field label="Nome">
        <TextInput name="name" maxLength={60} defaultValue={name} required />
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Ícone</legend>
        <div className="flex flex-wrap gap-2">
          {CHANNEL_ICONS.map((i) => (
            <label
              key={i.key}
              title={i.label}
              className="has-[:checked]:border-primary has-[:focus-visible]:ring-ring/40 bg-card inline-flex size-11 cursor-pointer items-center justify-center rounded-xl border has-[:checked]:bg-[#e6f0fc] has-[:checked]:shadow-[inset_0_0_0_1px_var(--primary)] has-[:focus-visible]:ring-4"
            >
              <input type="radio" name="icon" value={i.key} defaultChecked={i.key === icon} className="sr-only" />
              <ChannelIcon icon={i.key} className="size-5" />
              <span className="sr-only">{i.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}

async function Content() {
  const u = await requireAccess("settings");
  const result = listChannelsWithUse(getDb(), u);
  if (!result.ok) notFound();

  return (
    <div className="flex flex-col gap-6">
      <SettingsTabs
        current="/configuracoes/canais"
        actions={[
          {
            label: "Novo canal",
            icon: <Plus aria-hidden />,
            element: (
              <FormDrawer trigger={<><Plus aria-hidden /> Novo canal</>} title="Novo canal">
                <Form action={createChannelAction} buttonLabel="Criar">
                  <ChannelFields />
                </Form>
              </FormDrawer>
            ),
          },
        ]}
      />
      <section aria-labelledby="canais" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 id="canais" className="font-bold">
              Canais
            </h2>
            <p className="text-muted-foreground text-sm">Só os ativos aparecem em novas reservas. Em cada imóvel dá para desligar os que ele não usa.</p>
          </div>
        </div>
        <ul className="bg-card divide-y rounded-lg border">
          {result.channels.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
              <ChannelIcon icon={c.icon} className="size-5" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold break-words">{c.name}</p>
                <p className="text-muted-foreground text-xs">
                  {c.active ? "Ativo" : "Desativado"}
                  {c.inUse ? " · tem reservas" : ""}
                </p>
              </div>
              <FormDrawer trigger={<><Pencil aria-hidden /> Editar<span className="sr-only"> {c.name}</span></>} title={`Editar ${c.name}`} variant="outline" size="sm">
                <Form action={updateChannelAction.bind(null, c.id)} buttonLabel="Salvar canal">
                  <ChannelFields name={c.name} icon={c.icon} />
                </Form>
              </FormDrawer>
              <RowAction action={setChannelActiveAction.bind(null, c.id, !c.active)}>
                {c.active ? <PowerOff aria-hidden /> : <Power aria-hidden />}
                {c.active ? "Desativar" : "Ativar"}
                <span className="sr-only"> {c.name}</span>
              </RowAction>
              {c.inUse ? null : (
                <RowAction action={removeChannelAction.bind(null, c.id)}>
                  <Trash2 aria-hidden /> Remover<span className="sr-only"> {c.name}</span>
                </RowAction>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
