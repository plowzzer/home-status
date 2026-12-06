import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { getDb } from "@/db/client";
import { Campo, Entrada } from "@/components/ui/campo";
import { Formulario } from "@/app/acesso/formulario";
import { acaoAceitarConvite } from "@/app/acesso/actions";
import { segredoDaSessao } from "@/lib/acesso/segredo";
import { lerToken } from "@/lib/acesso/servico";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function PaginaConvite({ params }: PageProps<"/convite/[token]">) {
  return (
    <Suspense>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: Pick<PageProps<"/convite/[token]">, "params">) {
  await connection();
  const { token } = await params;
  const db = getDb();
  const convite = lerToken(db, segredoDaSessao(db), token, "convite");
  if (!convite) {
    return (
      <>
        <h1 className="text-xl font-extrabold tracking-tight">Convite inválido</h1>
        <p className="text-muted-foreground text-sm">Este link já foi usado ou venceu. Peça um novo ao Dono.</p>
        <Link href="/entrar" className="text-primary text-sm font-semibold underline-offset-4 hover:underline">
          Ir para o login
        </Link>
      </>
    );
  }
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-extrabold tracking-tight">Criar sua conta</h1>
        <p className="text-muted-foreground text-sm">
          Você foi convidado como <strong>{convite.papel === "gestor" ? "Gestor" : "Equipe"}</strong> com o e-mail {convite.email}.
        </p>
      </div>
      <Formulario action={acaoAceitarConvite.bind(null, token)} rotuloBotao="Criar conta e entrar">
        <Campo rotulo="Seu nome">
          <Entrada name="nome" autoComplete="name" required autoFocus />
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
