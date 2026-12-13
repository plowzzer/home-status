import { Suspense } from "react";
import { redirect } from "next/navigation";
import { authorizeAction } from "@/app/claude-actions/actions";
import { Button } from "@/components/ui/button";
import { can, type Role } from "@/lib/access/policies";
import { requireUser, sessionUser, urlBase } from "@/lib/access/session";
import { mcpResource } from "@/lib/mcp/http";
import { parseAuthorization } from "@/lib/mcp/oauth";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function AuthorizePage({ searchParams }: PageProps<"/autorizar">) {
  return (
    <Suspense>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/autorizar">, "searchParams">) {
  const query = await searchParams;
  const params = Object.fromEntries(Object.entries(query).filter((e): e is [string, string] => typeof e[1] === "string"));
  const parsed = parseAuthorization(params, mcpResource(await urlBase()));
  if (!parsed.ok) return <Message title="Pedido inválido" text={parsed.message} />;
  // Sem sessão, entra primeiro e volta para cá.
  if (!(await sessionUser())) redirect(`/entrar?next=${encodeURIComponent(`/autorizar?${new URLSearchParams(params)}`)}`);
  const user = await requireUser();
  if (!can(user.role as Role, "settings", "write")) return <Message title="Sem permissão" text="Só o Dono pode conectar o Claude." />;

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-extrabold tracking-tight">Conectar o Claude</h1>
        <p className="text-sm">
          <strong>{parsed.request.client}</strong> quer acessar os seus imóveis. Só autorize se foi você quem pediu essa conexão agora.
        </p>
      </div>
      <form action={authorizeAction.bind(null, params, true)} className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">O que o Claude pode fazer</legend>
          <Choice value="read" title="Só ler" text="Imóveis, fichas (com Wi-Fi e fechadura), calendário, preços, reservas com o nome do hóspede, anotações e esteira. Sem documentos, contatos ou financeiro." checked />
          <Choice value="write" title="Ler e gravar" text="O mesmo na leitura, e ainda cria e altera cadastros, reservas, preços, lançamentos e esteira. Não apaga nada nem registra desistência." />
        </fieldset>
        <Button type="submit" size="lg" className="h-11 rounded-md">
          Autorizar
        </Button>
        <Button type="submit" size="lg" variant="outline" className="h-11 rounded-md" formAction={authorizeAction.bind(null, params, false)}>
          Cancelar
        </Button>
      </form>
    </>
  );
}

function Choice({ value, title, text, checked }: { value: string; title: string; text: string; checked?: boolean }) {
  return (
    <label className="has-checked:border-primary flex cursor-pointer gap-3 rounded-md border p-3">
      <input type="radio" name="level" value={value} defaultChecked={checked} className="mt-1" />
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-bold">{title}</span>
        <span className="text-muted-foreground text-xs">{text}</span>
      </span>
    </label>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-xl font-extrabold tracking-tight">{title}</h1>
      <p className="text-sm">{text}</p>
    </div>
  );
}
