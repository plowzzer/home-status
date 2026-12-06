import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { Campo, Entrada } from "@/components/ui/campo";
import { Formulario } from "@/app/acesso/formulario";
import { acaoEntrar } from "@/app/acesso/actions";
import { existeUsuario } from "@/lib/acesso/servico";
import { usuarioAtual } from "@/lib/acesso/sessao";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function PaginaEntrar({ searchParams }: PageProps<"/entrar">) {
  return (
    <Suspense>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}

async function Conteudo({ searchParams }: Pick<PageProps<"/entrar">, "searchParams">) {
  if (await usuarioAtual()) redirect("/");
  if (!existeUsuario(getDb())) redirect("/primeiro-acesso");
  const { redefinida } = await searchParams;
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-extrabold tracking-tight">Entrar</h1>
        {redefinida ? <p className="text-sm font-semibold text-[#006c10]">Senha alterada. Entre com a nova senha.</p> : null}
      </div>
      <Formulario action={acaoEntrar} rotuloBotao="Entrar">
        <Campo rotulo="E-mail">
          <Entrada name="email" type="email" autoComplete="username" required autoFocus />
        </Campo>
        <Campo rotulo="Senha">
          <Entrada name="senha" type="password" autoComplete="current-password" required />
        </Campo>
      </Formulario>
      <Link href="/recuperar-senha" className="text-primary text-sm font-semibold underline-offset-4 hover:underline">
        Esqueci minha senha
      </Link>
    </>
  );
}
