import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { getDb } from "@/db/client";
import { Campo, Entrada } from "@/components/ui/campo";
import { Formulario } from "@/app/acesso/formulario";
import { acaoRedefinirSenha } from "@/app/acesso/actions";
import { segredoDaSessao } from "@/lib/acesso/segredo";
import { lerToken } from "@/lib/acesso/servico";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function PaginaRedefinir({ params }: PageProps<"/redefinir/[token]">) {
  return (
    <Suspense>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: Pick<PageProps<"/redefinir/[token]">, "params">) {
  await connection();
  const { token } = await params;
  const db = getDb();
  if (!lerToken(db, segredoDaSessao(db), token, "recuperacao")) {
    return (
      <>
        <h1 className="text-xl font-extrabold tracking-tight">Link inválido</h1>
        <p className="text-muted-foreground text-sm">Este link já foi usado ou venceu. Peça um novo.</p>
        <Link href="/recuperar-senha" className="text-primary text-sm font-semibold underline-offset-4 hover:underline">
          Pedir novo link
        </Link>
      </>
    );
  }
  return (
    <>
      <h1 className="text-xl font-extrabold tracking-tight">Nova senha</h1>
      <Formulario action={acaoRedefinirSenha.bind(null, token)} rotuloBotao="Salvar nova senha">
        <Campo rotulo="Nova senha" dica="Pelo menos 10 caracteres.">
          <Entrada name="senha" type="password" autoComplete="new-password" required minLength={10} autoFocus />
        </Campo>
        <Campo rotulo="Repita a senha">
          <Entrada name="confirmacao" type="password" autoComplete="new-password" required />
        </Campo>
      </Formulario>
    </>
  );
}
