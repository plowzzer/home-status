import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { getDb } from "@/db/client";
import { Field, TextInput } from "@/components/ui/field";
import { Form } from "@/app/access/form";
import { resetPasswordAction } from "@/app/access/actions";
import { sessionSecret } from "@/lib/access/secret";
import { readToken } from "@/lib/access/service";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function ResetPage({ params }: PageProps<"/redefinir/[token]">) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<PageProps<"/redefinir/[token]">, "params">) {
  await connection();
  const { token } = await params;
  const db = getDb();
  if (!readToken(db, sessionSecret(db), token, "recovery")) {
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
      <Form action={resetPasswordAction.bind(null, token)} buttonLabel="Salvar nova senha">
        <Field label="Nova senha" hint="Pelo menos 10 caracteres.">
          <TextInput name="password" type="password" autoComplete="new-password" required minLength={10} autoFocus />
        </Field>
        <Field label="Repita a senha">
          <TextInput name="confirmation" type="password" autoComplete="new-password" required />
        </Field>
      </Form>
    </>
  );
}
