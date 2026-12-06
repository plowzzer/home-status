import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { Campo, Entrada } from "@/components/ui/campo";
import { Formulario } from "@/app/acesso/formulario";
import { acaoPrimeiroAcesso } from "@/app/acesso/actions";
import { existeUsuario } from "@/lib/acesso/servico";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function PaginaPrimeiroAcesso() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  await connection();
  if (existeUsuario(getDb())) redirect("/entrar");
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-extrabold tracking-tight">Primeiro acesso</h1>
        <p className="text-muted-foreground text-sm">Crie a conta do Dono, que gerencia tudo e convida as outras pessoas.</p>
      </div>
      <Formulario action={acaoPrimeiroAcesso} rotuloBotao="Criar conta e entrar">
        <Campo rotulo="Seu nome">
          <Entrada name="nome" autoComplete="name" required autoFocus />
        </Campo>
        <Campo rotulo="E-mail">
          <Entrada name="email" type="email" autoComplete="username" required />
        </Campo>
        <Campo rotulo="Senha" dica="Pelo menos 10 caracteres.">
          <Entrada name="senha" type="password" autoComplete="new-password" required minLength={10} />
        </Campo>
        <Campo rotulo="Repita a senha">
          <Entrada name="confirmacao" type="password" autoComplete="new-password" required />
        </Campo>
      </Formulario>
    </>
  );
}
