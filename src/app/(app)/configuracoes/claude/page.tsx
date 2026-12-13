import { Suspense } from "react";
import { Form } from "@/app/access/form";
import { CopyButton } from "@/app/access/copy-button";
import { revokeConnectionAction } from "@/app/claude-actions/actions";
import { Card } from "@/components/ui/card";
import { getDb } from "@/db/client";
import { requireAccess, urlBase } from "@/lib/access/session";
import { mcpResource } from "@/lib/mcp/http";
import { listConnections } from "@/lib/mcp/oauth";
import { SettingsTabs } from "../tabs";

export const instant = false;

export default function ClaudeSettings() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

const day = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: process.env.TZ ?? "America/Sao_Paulo" });

async function Content() {
  const user = await requireAccess("settings");
  const connections = listConnections(getDb(), user);
  const url = mcpResource(await urlBase());
  return (
    <div className="flex flex-col gap-6">
      <SettingsTabs current="/configuracoes/claude" />
      <Card className="gap-3 p-5">
        <h2 className="font-extrabold">Conectar</h2>
        <p className="text-sm">
          No Claude, abra <strong>Configurações → Conectores → Adicionar conector personalizado</strong> e cole este endereço. Na hora de autorizar, você escolhe entre só ler ou ler e gravar.
        </p>
        <div className="bg-muted flex items-center gap-2 rounded-md p-3 text-xs">
          <code className="min-w-0 flex-1 break-all">{url}</code>
          <CopyButton text={url} />
        </div>
        <p className="text-muted-foreground text-xs">No Claude Code: claude mcp add --transport http imoveis {url}</p>
        {url.startsWith("https://") ? null : (
          <p className="text-destructive text-sm font-semibold">O claude.ai e o celular só conectam por HTTPS: defina APP_URL com o endereço público do app.</p>
        )}
      </Card>
      <section className="flex flex-col gap-3">
        <h2 className="font-extrabold">Conexões</h2>
        {connections.length === 0 ? <p className="text-muted-foreground text-sm">Nenhuma conexão ainda.</p> : null}
        {connections.map((c) => (
          <Card key={c.id} className="flex-row flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-col">
              <span className="text-sm font-bold">{c.client}</span>
              <span className="text-muted-foreground text-xs">
                {c.level === "write" ? "Ler e gravar" : "Só ler"} · autorizada por {c.userName} em {day.format(c.createdAt)} · {c.lastUsedAt ? `usada em ${day.format(c.lastUsedAt)}` : "ainda não usada"}
              </span>
            </div>
            <Form action={revokeConnectionAction.bind(null, c.id)} buttonLabel="Desconectar" variant="destructive">
              {null}
            </Form>
          </Card>
        ))}
      </section>
    </div>
  );
}
