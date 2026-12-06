import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { getDb } from "@/db/client";
import { Field, TextInput } from "@/components/ui/field";
import { Form } from "@/app/access/form";
import { acceptInvitationAction } from "@/app/access/actions";
import { sessionSecret } from "@/lib/access/secret";
import { readToken } from "@/lib/access/service";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function InvitationPage({ params }: PageProps<"/convite/[token]">) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<PageProps<"/convite/[token]">, "params">) {
  await connection();
  const { token } = await params;
  const db = getDb();
  const invitation = readToken(db, sessionSecret(db), token, "invitation");
  if (!invitation) {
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
          Você foi convidado como <strong>{invitation.role === "manager" ? "Gestor" : "Equipe"}</strong> com o e-mail {invitation.email}.
        </p>
      </div>
      <Form action={acceptInvitationAction.bind(null, token)} buttonLabel="Criar conta e entrar">
        <Field label="Seu nome">
          <TextInput name="name" autoComplete="name" required autoFocus />
        </Field>
        <Field label="Senha" hint="Pelo menos 10 caracteres.">
          <TextInput name="password" type="password" autoComplete="new-password" required minLength={10} />
        </Field>
        <Field label="Repita a senha">
          <TextInput name="confirmation" type="password" autoComplete="new-password" required />
        </Field>
      </Form>
    </>
  );
}
