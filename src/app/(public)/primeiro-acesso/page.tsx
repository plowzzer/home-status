import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { Field, TextInput } from "@/components/ui/field";
import { Form } from "@/app/access/form";
import { firstAccessAction } from "@/app/access/actions";
import { userExists } from "@/lib/access/service";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

export default function FirstAccessPage() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await connection();
  if (userExists(getDb())) redirect("/entrar");
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-extrabold tracking-tight">Primeiro acesso</h1>
        <p className="text-muted-foreground text-sm">Crie a conta do Dono, que gerencia tudo e convida as outras pessoas.</p>
      </div>
      <Form action={firstAccessAction} buttonLabel="Criar conta e entrar">
        <Field label="Seu nome">
          <TextInput name="name" autoComplete="name" required autoFocus />
        </Field>
        <Field label="E-mail">
          <TextInput name="email" type="email" autoComplete="username" required />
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
